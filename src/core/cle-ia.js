// Clé d'IA (Anthropic) saisie dans l'appli : chiffrée en AES-256-GCM, clé dérivée par scrypt de la phrase d'instance
// (OMNIA_BACKUP_PHRASE, qui reste dans l'environnement). Jamais en clair en base, dans git ni dans le journal ;
// elle suit la sauvegarde chiffrée de l'instance, donc survit aux redémarrages de l'hébergeur.
import crypto from 'node:crypto';
import { createAI } from '../ai/index.js';

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const NAME = 'ia.anthropic';
const FORMAT = /^sk-ant-[\w-]{20,}$/;

export function createAiKey({ db, audit, ai, phrase, model = '', now, fail, verify }) {
  const usable = typeof phrase === 'string' && phrase.length >= 12;
  const read = () => {
    const row = db.get('SELECT data FROM secrets WHERE name = ?', NAME);
    if (!row || !usable) return null;
    try {
      const e = JSON.parse(row.data);
      const decipher = crypto.createDecipheriv('aes-256-gcm', crypto.scryptSync(phrase, Buffer.from(e.salt, 'hex'), 32, SCRYPT), Buffer.from(e.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(e.tag, 'hex'));
      return Buffer.concat([decipher.update(Buffer.from(e.data, 'hex')), decipher.final()]).toString('utf8');
    } catch { return null; } // phrase changée ou donnée altérée : la clé est considérée absente
  };
  const apply = (key) => ai.reconfigure({ provider: 'anthropic', apiKey: key, model });
  // Vérification réelle (quelques jetons) avant d'enregistrer : une clé fausse n'écrase jamais une clé qui marche.
  const check = verify ?? (async (key) => { await createAI({ provider: 'anthropic', apiKey: key, model }).complete({ prompt: 'Réponds : ok', maxTokens: 8 }); });

  return {
    usable,
    // Au démarrage : la clé de l'appli, si elle existe, prend la main sur l'environnement.
    load() { const key = read(); if (key) apply(key); return Boolean(key); },
    status() { const key = read(); return { stockee: Boolean(key), utilisable: usable, fin: key ? key.slice(-4) : null }; },
    async set(value) {
      if (!usable) fail('Phrase d\'instance absente : définissez OMNIA_BACKUP_PHRASE (12 caractères au moins) chez l\'hébergeur', 409);
      const key = String(value ?? '').trim();
      if (!FORMAT.test(key)) fail('Clé invalide : une clé Anthropic commence par « sk-ant- »');
      try { await check(key); } catch (e) { fail(`Clé refusée par Anthropic : ${String(e.message).replace(key, '…').slice(0, 200)}`, 400); }
      const salt = crypto.randomBytes(16); const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(phrase, salt, 32, SCRYPT), iv);
      const data = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
      const stored = JSON.stringify({ salt: salt.toString('hex'), iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), data: data.toString('hex') });
      db.run('INSERT INTO secrets (name, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at', NAME, stored, now());
      apply(key);
      audit.record({ event: 'ia.cle_enregistree', entity: 'instance', detail: {} });
      return this.status();
    },
    remove() {
      db.run('DELETE FROM secrets WHERE name = ?', NAME);
      ai.reconfigure({ provider: 'local' });
      audit.record({ event: 'ia.cle_retiree', entity: 'instance', detail: {} });
      return this.status();
    },
  };
}
