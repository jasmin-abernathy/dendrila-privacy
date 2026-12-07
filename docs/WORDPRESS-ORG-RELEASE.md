# Dendrila Privacy — procédure WordPress.org

Ce document sépare volontairement le développement GitHub de la distribution WordPress.org.

## 1. Principe

- **GitHub** = dépôt de développement, documentation, issues, tests et CI.
- **ZIP GitHub Actions** = archive installable produite automatiquement à partir des seuls fichiers de distribution.
- **SVN WordPress.org** = dépôt de publication, à alimenter uniquement avec des versions prêtes à être distribuées.

WordPress.org ne doit pas servir de dépôt de développement quotidien.

## 2. Versionnement

Pendant le développement GitHub, une version de test telle que `0.0.2-test4` peut rester utilisée.

Avant une vraie publication WordPress.org :

1. choisir une version numérique, par exemple `0.0.2` ou `0.1.0` ;
2. mettre exactement la même version dans :
   - le header `Version:` de `dendrila-privacy.php` ;
   - `Pixel_Trackers_Manager_Plugin::VERSION` ;
   - `Stable tag:` de `readme.txt` ;
3. utiliser cette version numérique pour le tag SVN WordPress.org.

Les tags SVN WordPress.org doivent être des numéros de version composés de chiffres et de points. Ne pas publier un tag SVN `0.0.2-test4`.

Le workflow GitHub refuse également un tag GitHub `v...` de publication s'il n'est pas numérique ou s'il ne correspond pas à la version déclarée dans PTM.

## 3. Tested up to

`Tested up to` doit indiquer une version de WordPress réellement testée. Ne pas annoncer une version supérieure à la version stable courante, sauf release candidate officiellement disponible.

Pour PTM, WordPress 7.1 est la version stable courante au moment de cette procédure. La checklist dédiée doit être réellement exécutée avant de considérer `Tested up to: 7.1` comme validé pour une publication.

## 4. Contrôles automatiques GitHub

Le workflow `.github/workflows/quality-and-build.yml` exécute automatiquement :

- cohérence `Version` / constante runtime / `Stable tag` ;
- limite de cinq tags WordPress.org ;
- taille du `readme.txt` ;
- lint PHP sur PHP 7.4, 8.3 et 8.4 ;
- contrôle de syntaxe JavaScript ;
- Plugin Check officiel WordPress ;
- génération de l'archive installable avec `rsync` et `.distignore` ;
- test de l'intégrité du ZIP ;
- contrôle qu'aucun fichier réservé au développement ne fuit dans le ZIP ;
- calcul SHA-256 de l'archive.

Le ZIP est généré lors d'une publication stable par tag `vX.Y.Z` ou d'un lancement manuel du workflow de qualité. Les push ordinaires sur `master` n'exécutent que les contrôles rapides. Il est disponible dans les **Artifacts** de la dernière exécution GitHub Actions.

Les erreurs Plugin Check ne doivent pas être masquées pour obtenir artificiellement un workflow vert. Les erreurs réellement applicables au code deviennent des critères bloquants de publication.

## 5. Contenu de l'archive

Le ZIP distribué doit contenir une seule racine :

`dendrila-privacy/`

Il contient notamment :

- `dendrila-privacy.php` ;
- `readme.txt` ;
- `LICENSE` ;
- `changelog.txt` ;
- `includes/` ;
- `assets/` utilisés par le plugin à l'exécution.

Il ne contient pas :

- `.github/` ;
- `docs/` ;
- README GitHub ;
- fichiers de contribution / sécurité / code de conduite ;
- `.git*`, `.editorconfig`, `.distignore` ;
- archives ou fichiers temporaires.

`.distignore` est la source de vérité pour cette séparation.

## 6. Readme WordPress.org

Depuis 2025, WordPress.org exige que les informations de base du `readme.txt` soumis au répertoire soient fournies en **anglais standard**. Les traductions sont gérées ensuite par l'infrastructure de traduction WordPress.org.

Le `readme.txt` doit donc :

- être rédigé en anglais ;
- rester concis ;
- utiliser au maximum cinq tags ;
- conserver un `Stable tag` identique à la version publiée ;
- documenter clairement les services externes ;
- **vérifier que toute nouvelle fonctionnalité visible pour l’utilisateur est également mentionnée dans la section principale `== Description ==` / liste des fonctions lorsqu’elle mérite d’être découverte depuis la fiche publique** ;
- ne pas promettre ou garantir une conformité juridique ;
- conserver uniquement le changelog de la version courante, l'historique détaillé restant dans `changelog.txt`.

Les README GitHub `README.md` et `README.fr.md` restent bilingues et ne sont pas distribués dans le ZIP WordPress.org.

## 7. Services externes facultatifs

Les recherches de registre sont facultatives et uniquement déclenchées par une action explicite d’un administrateur.

Le `readme.txt` doit continuer à documenter chaque fournisseur réellement appelé :

- France : Recherche d’entreprises / DINUM ;
- Norvège : Enhetsregisteret / Brønnøysundregistrene ;
- UE prise en charge + Irlande du Nord : VIES / Commission européenne.

Pour chaque service : données envoyées, moment du déclenchement, destinataire, lien de service et information de confidentialité. Aucun audit, contenu de page, réponse de l’assistant ou choix visiteur ne doit être joint à la requête.

## 8. Blocages Plugin Check à traiter avant première soumission

Le premier passage réel de Plugin Check 2.1.0 a permis de séparer les faux positifs liés au dépôt de développement des problèmes qui concernent vraiment le plugin distribué.

Les principaux sujets à fermer avant la première soumission sont suivis dans `docs/PLUGIN-CHECK-2026-08-31.md` et comprennent notamment :

- échappement de plusieurs sorties HTML dynamiques ;
- revue des nonces et de la sanitisation de quelques entrées `POST` / paramètres de preview ;
- suppression ou remplacement des `error_log()` de développement ;
- adaptation du garde-fou de consentement précoce afin de respecter les règles WordPress d'enqueue des scripts ;
- analyse du signalement d'offloading de contenu distant ;
- stratégie d'internationalisation et dossier `languages/` cohérent.

## 9. Avant soumission initiale

À faire manuellement en plus de la CI :

- [ ] aucune **ERROR** Plugin Check sur l'archive distribuable ;
- [ ] chaque WARNING restant a été compris et explicitement accepté ;
- [ ] exécuter la checklist P0 complète ;
- [ ] tester réellement WordPress 7.1 ;
- [ ] tester Gutenberg ;
- [ ] tester Elementor ;
- [ ] tester Divi ;
- [ ] tester la bannière et Gérer mes choix sur mobile ;
- [ ] tester installation propre, mise à jour et désactivation ;
- [ ] tester avec `WP_DEBUG` actif ;
- [ ] relire la **Description publique WordPress.org** : toute fonctionnalité ajoutée depuis la version précédente qui mérite d’être visible sur la fiche est présente dans `== Description ==`, pas seulement dans le changelog ou `External services` ;
- [ ] passer le `readme.txt` dans le validateur officiel WordPress.org ;
- [ ] installer le ZIP exact généré par GitHub Actions sur un WordPress de test vierge.

## 10. Après approbation WordPress.org

WordPress.org fournit un dépôt SVN avec notamment :

- `/trunk` pour le code courant ;
- `/tags/VERSION` pour les versions publiées ;
- `/assets` pour les icônes, bannières et captures de la fiche WordPress.org.

Attention : le dossier runtime `assets/` du plugin n'est pas le même concept que le `/assets` situé à la racine du dépôt SVN WordPress.org.

### Publication automatisée

1. Intégrer le code prêt sur `master`. Mettre à jour header, constante runtime, `Stable tag`, changelog et relire le descriptif public avant de choisir la version. Le tag stable matérialise la décision de publication.
2. Vérifier que le secret `SVN_PASSWORD` est configuré dans [les secrets Actions du dépôt](https://github.com/jasmin-abernathy/dendrila-privacy/settings/secrets/actions). Si le mot de passe SVN est régénéré, actualiser tous les dépôts du compte.
3. En option, lancer manuellement [WordPress.org SVN release](https://github.com/jasmin-abernathy/dendrila-privacy/actions/workflows/publish-wordpressorg.yml) sur `master` : mode lecture seule, vérification du package et du secret configuré ; aucune écriture SVN.
4. Créer et pousser un tag GitHub numérique `vX.Y.Z` sur le commit validé de `master`, avec Git, l'interface GitHub ou l'API authentifiée (pas le GITHUB_TOKEN automatique d'un autre workflow). Ne jamais déplacer/réutiliser un tag stable.
5. Le workflow générique vérifie que le commit appartient à `master`, que les versions sont cohérentes et que le tag SVN n'existe pas. Il appelle les contrôles de qualité (PHP, JS, Plugin Check du package exact, ZIP) et le test Chromium de consentement. Un échec bloque la publication.
6. Après réussite, un seul commit SVN met à jour trunk et crée tags/X.Y.Z. Le script compare le contenu de trunk et du tag à la distribution locale. Il n'écrase aucun ancien tag et ne modifie pas les visuels de la fiche. Vérifier la fiche et le téléchargement WordPress.org ; respecter une éventuelle confirmation de publication demandée par WordPress.org.

Les workflows historiques de publication figés sur une version ont été retirés du dossier actif (historique Git conservé). Le workflow d'icône reste indépendant. Les commits de développement et les vérifications manuelles n'écrivent rien dans le SVN. Si une publication échoue après création du tag GitHub, ne pas déplacer le tag ; en cas de problème de code, corriger dans une nouvelle version. Un run échoué pour cause transitoire peut être relancé sur son commit exact.

## Identité visuelle sur WordPress.org

- Le logo officiel utilisé dans le tableau de bord Dendrila Privacy est `assets/logo-mark.svg` (balance de justice et feuille).
- La même source, **strictement identique**, est conservée sous `.wordpress-org/icon.svg` pour WordPress.org.
- `tools/build_wporg_icons.py` produit les deux PNG de repli `icon-128x128.png` et `icon-256x256.png`, fond transparent, à partir du SVG original.
- Le workflow `.github/workflows/publish-wordpress-icon.yml` vérifie les images en PR, puis, sur `master`, ne publie **que** `icon.svg` et ces deux PNG dans le dossier **SVN /assets**. Il n'envoie ni code PHP, ni trunk, ni tag de version.
- Il utilise le secret Actions `SVN_PASSWORD` et l'identifiant WordPress.org `juliane16`. En l'absence du secret, il échoue sans modifier SVN.
- La publication d'une **nouvelle version du plugin** ne touche pas au dossier SVN `/assets` ; l'automatisation d'icône séparée reste responsable des visuels.
- Le dossier `.wordpress-org` et les outils de génération sont exclus du ZIP du plugin par `.distignore`.

Les images WordPress.org sont mises en cache et peuvent mettre du temps à apparaître après le commit SVN.
