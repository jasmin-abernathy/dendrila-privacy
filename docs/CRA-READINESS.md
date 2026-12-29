# Cyber Resilience Act — préparation éditeur (29 décembre 2026)

Sources officielles : https://digital-strategy.ec.europa.eu/fr/policies/cra-reporting ; https://digital-strategy.ec.europa.eu/en/policies/cra-open-source ; https://digital-strategy.ec.europa.eu/fr/policies/cra-summary.

- Qualifier juridiquement chaque édition distribuée et le rôle de l'éditeur (fabricant, gestionnaire open source ou hors champ). La commercialisation d'une édition ne suffit pas à conclure au statut de tous les dépôts.
- Si fabricant couvert : signalement des vulnérabilités activement exploitées et incidents graves depuis le 11 septembre 2026, alerte initiale dans les 24 h, notification dans les 72 h, rapport final selon la catégorie.
- Préserver les preuves, établir l'impact, prévenir les personnes responsables, traiter la vulnérabilité, communiquer aux utilisateurs concernés et contrôler les délais applicables. Ne jamais publier les secrets ni les données clients.
- Préparer les exigences applicables à partir du 11 décembre 2027 : analyse de risques, traitement des vulnérabilités, documentation technique, distribution des correctifs, durée de maintenance annoncée, inventaire de composants, évaluation de conformité selon la qualification.
- SECURITY.md / SECURITY.fr.md définissent déjà le canal de signalement. Vérifier l'activation du signalement privé GitHub et désigner une personne responsable joignable. Aucun engagement de durée de support ni marquage CE n'est inventé par ce chantier.
- Inventaire de départ : PHP/WordPress (environnement), scripts PHP/JS/CSS internes, intégrations facultatives WordPress Consent API et constructeurs de pages. Vérifier les fichiers distribués et dépendances tierces avant de produire un SBOM de version. Les actions CI ne sont pas incluses dans le ZIP.
