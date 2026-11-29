# Claude Code payé par la clé API, depuis un téléphone

Les sessions cloud de claude.ai utilisent toujours l'abonnement : une clé API y est ignorée. Un Codespace est une
machine Linux ordinaire : Claude Code y lit `ANTHROPIC_API_KEY` et consomme le crédit de la Console Anthropic.

1. Console Anthropic : créer une clé dédiée (plafond de dépense bas), sur un compte qui a du crédit.
2. GitHub, Réglages, Codespaces, Secrets : ajouter `ANTHROPIC_API_KEY`, accès à ce dépôt. Ne jamais la coller ailleurs.
3. Dépôt, bouton Code, onglet Codespaces, Créer. Ouvrir dans le navigateur du téléphone.
4. Dans le terminal : `claude`. Accepter l'usage de la clé quand il le demande, puis `/status` doit indiquer la clé API.
5. Arrêter le Codespace quand on a fini (il consomme du temps de calcul tant qu'il tourne).
