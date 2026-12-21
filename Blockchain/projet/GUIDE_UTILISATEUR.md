# Mode d'emploi du site DiplomaChain

Ce guide explique comment utiliser l'interface web, du démarrage jusqu'à la vérification d'un diplôme. Il s'adresse aux administrateurs, aux institutions, aux étudiants et aux vérificateurs.

## 1. Démarrer le site en local

### Première utilisation

Il faut avoir installé Node.js. Ouvrir PowerShell et se placer dans le dossier du projet :

```powershell
Set-Location "C:\Users\hp\Documents\Inge\ING 3 ANNEE\Blockchain\projet"
```

Installer les dépendances une seule fois :

```powershell
npm install
npm --prefix web install
```

### À chaque lancement

Ouvrir trois fenêtres PowerShell dans le dossier du projet.

**Fenêtre 1 — démarrer la blockchain locale :**

```powershell
npm run node
```

Laisser cette fenêtre ouverte. Elle affiche les comptes locaux de démonstration et leurs clés de test.

**Fenêtre 2 — déployer le contrat :**

```powershell
npm run deploy:local
```

Attendre le message de confirmation et l'adresse du contrat.

Après une modification du contrat, comme l'ajout de la signature EIP-712, il faut déployer cette nouvelle version. Pour repartir proprement, arrêter le nœud de la fenêtre 1 avec `Ctrl+C`, le redémarrer, puis exécuter à nouveau `npm run deploy:local`. Le déploiement met à jour l'adresse que le site charge depuis `web/src/deployment.json`.

**Fenêtre 3 — démarrer le site :**

```powershell
npm run web
```

Ouvrir ensuite **http://localhost:5173** dans le navigateur.

> Si le nœud Hardhat est arrêté puis redémarré, sa blockchain locale repart de zéro. Il faut relancer le déploiement avec `npm run deploy:local`.

## 2. Préparer MetaMask pour la démonstration

MetaMask sert à connecter une adresse et à confirmer les opérations qui écrivent sur la blockchain.

### Ajouter le réseau Hardhat

Dans MetaMask, ajouter manuellement un réseau avec ces paramètres :

| Champ | Valeur |
|---|---|
| Nom du réseau | Hardhat Local |
| URL RPC | `http://127.0.0.1:8545` |
| ID de chaîne | `31337` |
| Symbole | `ETH` |

Sélectionner ensuite ce réseau dans MetaMask.

### Importer un compte de démonstration

Dans MetaMask, choisir **Ajouter un compte** puis **Importer un compte**. Copier la clé privée d'un compte de test affichée dans la fenêtre 1 (Hardhat).

- Le compte administrateur/émetteur est indiqué par la sortie du déploiement.
- Pour jouer le rôle d'étudiant, importer un autre compte Hardhat et utiliser son adresse comme adresse du titulaire.

**Sécurité :** les clés affichées par Hardhat sont des clés publiquement connues. Elles sont réservées au réseau local de démonstration. Ne les utilisez jamais sur Sepolia, le réseau principal ou un portefeuille contenant de vrais fonds. Ne partagez jamais la phrase de récupération ou les clés de votre vrai portefeuille.

## 3. Comprendre la barre de navigation

Le site comporte quatre onglets :

- **Vérifier** : vérifier publiquement un diplôme. Aucun portefeuille n'est nécessaire.
- **Institution** : émettre un diplôme, le révoquer ou gérer les émetteurs selon les rôles du compte.
- **Étudiant** : consulter les diplômes associés à l'adresse connectée et générer un QR code.
- **Historique** : consulter les événements d'émission et de révocation enregistrés sur la blockchain.

Le bouton **Connecter**, en haut à droite, ouvre MetaMask et relie le site au compte sélectionné. Une connexion ne donne pas automatiquement des droits : le contrat contrôle si ce compte est administrateur ou émetteur.

Après avoir changé de compte ou de réseau dans MetaMask, recliquer sur **Connecter** afin que l'application relise les rôles du compte sélectionné.

## 4. Utiliser l'espace Institution

### 4.1 Émettre un diplôme

Se connecter avec un compte qui possède le rôle d'émetteur. Dans la démonstration, le compte ayant déployé le contrat reçoit ce rôle au déploiement.

1. Ouvrir l'onglet **Institution**.
2. Dans **Adresse du titulaire**, saisir l'adresse Ethereum de l'étudiant. Il s'agit de l'adresse publique du portefeuille, pas de sa clé privée.
3. Dans **Métadonnées / URI**, laisser le champ vide pour la démonstration locale, ou saisir une URI qui ne contient aucune donnée personnelle confidentielle.
4. Cliquer sur **Choisir le diplôme PDF** et sélectionner le fichier original.
5. Cliquer sur **Signer et émettre**.
6. Dans MetaMask, examiner et signer la demande de signature de données typées. Cette étape signe le hash du PDF et les informations associées ; elle ne paie pas de gas et n'envoie pas encore de transaction.
7. Après signature, MetaMask affiche une seconde demande : la transaction d'émission. Vérifier le réseau et confirmer le paiement du gas.
8. Attendre la confirmation. Le contrat vérifie que la signature correspond au compte émetteur, au titulaire, au hash, à l'URI et au nonce avant d'enregistrer le diplôme.
9. Le site affiche un message de succès et un identifiant de diplôme (`diplomaId`). Copier et conserver cet identifiant pour les vérifications et une éventuelle révocation.

Le site calcule le SHA-256 du PDF dans le navigateur. Le fichier lui-même n'est ni téléversé sur la blockchain ni envoyé à un serveur par cette opération.

La signature EIP-712 est enregistrée par le contrat avec le diplôme. Elle est publiquement lisible et permet de vérifier que le compte émetteur a signé les champs de l'émission. Elle ne prouve pas, à elle seule, l'identité juridique de l'institution.

Le champ URI est facultatif dans l'interface. S'il reste vide, le site transmet `offchain://metadata` au contrat : cela ne crée pas de stockage de métadonnées. N'inscrivez pas de nom, numéro étudiant, date de naissance ou autre information privée dans l'URI, car celle-ci est publique sur la blockchain.

### 4.2 Autoriser un nouvel émetteur (administrateur seulement)

Cette section est affichée uniquement lorsque le compte connecté possède le rôle administrateur.

1. Dans **Gestion des émetteurs**, saisir l'adresse Ethereum de l'institution.
2. Cliquer sur **Autoriser**.
3. Confirmer l'opération dans MetaMask.

L'adresse pourra ensuite émettre des diplômes. Selon le changement de compte, reconnecter le portefeuille pour actualiser les rôles affichés.

### 4.3 Retirer un émetteur (administrateur seulement)

1. Saisir l'adresse de l'émetteur dans le même champ.
2. Cliquer sur **Retirer**.
3. Confirmer la transaction dans MetaMask.

L'adresse ne pourra plus effectuer de nouvelles émissions ni de révocations. Le retrait ne supprime pas les diplômes et les événements précédemment inscrits. Dans cette version, une fois retiré, l'émetteur ne peut plus appeler la fonction de révocation.

### 4.4 Révoquer un diplôme

Seul l'émetteur d'origine du diplôme peut le révoquer, et le compte doit toujours détenir le rôle émetteur.

1. Dans **Révoquer**, saisir l'identifiant complet du diplôme.
2. Choisir un motif : **Erreur de saisie**, **Fraude** ou **Plagiat**.
3. Cliquer sur **Révoquer le diplôme**.
4. Confirmer la transaction dans MetaMask.
5. Vérifier le résultat dans l'onglet **Vérifier** ou **Historique**.

La révocation est permanente dans ce contrat. Le motif est public et reste consultable. Une double révocation est refusée.

## 5. Utiliser l'espace Étudiant

1. Dans MetaMask, sélectionner le compte étudiant dont l'adresse a été utilisée lors de l'émission.
2. Sur le site, cliquer sur **Connecter** pour actualiser le compte.
3. Ouvrir l'onglet **Étudiant**.
4. Cliquer sur **Charger mes diplômes**.
5. Examiner l'état, l'identifiant abrégé, l'adresse de l'émetteur et, si le diplôme est révoqué, le motif.

Si la liste est vide, vérifier que le compte connecté correspond exactement à l'adresse du titulaire enregistrée lors de l'émission.

### Générer un QR code

1. Cliquer sur **QR de vérification** sur la ligne du diplôme souhaité.
2. Le QR code s'affiche sous la liste.
3. Le QR contient une URL de vérification, l'identifiant du diplôme et son hash.
4. En ouvrant cette URL dans le site, les champs de vérification sont préremplis. L'utilisateur doit encore cliquer sur **Vérifier l'authenticité**.

Le site génère le QR, mais ne possède pas de fonction caméra pour scanner un QR. Pour une démonstration sur un téléphone, le site doit être accessible depuis ce téléphone ; une adresse `localhost` désigne le téléphone lui-même et non l'ordinateur qui héberge le site.

## 6. Vérifier un diplôme sans portefeuille

La vérification est publique et ne nécessite ni connexion MetaMask ni transaction.

1. Demander à l'étudiant l'identifiant complet du diplôme.
2. Ouvrir l'onglet **Vérifier**.
3. Saisir l'identifiant dans **Identifiant du diplôme**.
4. Fournir le document ou son hash :
   - pour vérifier un fichier, sélectionner le PDF original dans **Déposer le diplôme PDF** ;
   - pour vérifier avec un hash déjà connu, le saisir dans **Ou empreinte SHA-256**.
5. Cliquer sur **Vérifier l'authenticité**.
6. Lire le résultat.

Il faut toujours fournir l'identifiant **et** soit le PDF, soit le hash. Un hash seul ne permet pas de retrouver automatiquement un diplôme. Si un PDF est sélectionné et qu'un hash a aussi été saisi, le fichier sélectionné est utilisé.

Résultats possibles :

- **Valide** : le hash correspond à l'identifiant et le diplôme n'est pas révoqué.
- **Document différent** : l'identifiant existe, mais le hash du fichier ou le hash saisi ne correspond pas.
- **Révoqué** : le fichier correspond au diplôme, mais l'institution l'a révoqué.
- **Diplôme introuvable** : l'identifiant n'existe pas dans le contrat configuré.

Pour les diplômes reconnus, la page affiche aussi l'adresse abrégée de l'émetteur et la date d'émission. La page ne révèle pas le nom de l'étudiant, car cette information n'est pas enregistrée par le contrat.

### Pourquoi le PDF original est important

Le hash porte sur les octets exacts du fichier. Une version réenregistrée, recompressée, signée ou réexportée peut produire un hash différent, même si son apparence semble identique. Pour une vérification fiable, utiliser le fichier original émis par l'institution.

## 7. Consulter l'Historique

1. Ouvrir **Historique**.
2. Le site récupère les événements d'émission et de révocation du contrat, puis affiche les plus récents en premier.
3. Chaque ligne indique le type d'événement, l'identifiant du diplôme et le numéro du bloc.

Si aucun événement n'apparaît, vérifier que le contrat a été déployé sur le réseau actuellement configuré et qu'il y a eu des émissions ou révocations. L'historique porte sur le contrat et le réseau utilisés par le site.

## 8. Parcours de démonstration complet

1. Démarrer le nœud Hardhat, déployer le contrat et démarrer le site.
2. Connecter le compte administrateur/émetteur dans MetaMask.
3. Choisir un autre compte Hardhat comme titulaire et noter son adresse.
4. Émettre un PDF à cette adresse depuis **Institution**. Garder le `diplomaId`.
5. Dans MetaMask, sélectionner le compte étudiant, recliquer sur **Connecter**, puis charger les diplômes.
6. Générer son QR code.
7. Revenir au compte émetteur et vérifier le PDF avec son ID depuis **Vérifier** : le résultat doit être **Valide**.
8. Tester un autre PDF avec le même ID : le résultat doit être **Document différent**.
9. Révoquer le diplôme avec un motif depuis **Institution**.
10. Vérifier à nouveau le PDF original : le résultat doit être **Révoqué**.
11. Ouvrir **Historique** pour voir l'émission et la révocation.

## 9. Problèmes courants

### Le bouton d'émission indique « Rôle émetteur requis »

Le compte sélectionné n'a pas le rôle `ISSUER_ROLE`. Dans la démonstration, sélectionner le compte utilisé lors du déploiement. Sinon, demander à l'administrateur d'autoriser l'adresse, puis reconnecter MetaMask.

### MetaMask demande un autre réseau

Sélectionner **Hardhat Local** (Chain ID `31337`) pour la démonstration locale. Un contrat déployé en local n'existe pas automatiquement sur Sepolia ou sur un autre réseau.

### Erreur au moment de confirmer une transaction

Vérifier que le nœud Hardhat est en marche, que le contrat a été déployé sur ce nœud, que MetaMask utilise le bon réseau et que le compte possède des ETH locaux de test.

### MetaMask demande deux confirmations lors de l'émission

C'est normal : la première demande est la signature numérique EIP-712 du contenu du diplôme ; la seconde est la transaction qui enregistre le diplôme sur la blockchain et nécessite du gas. Si la signature est refusée, aucune transaction d'émission n'est envoyée.

### Le site indique « Contrat non configuré » ou ne trouve pas le diplôme

Redémarrer le nœud si nécessaire, puis exécuter `npm run deploy:local` après son démarrage. Vérifier que le terminal affiche une adresse de contrat et que MetaMask utilise le réseau local.

### La liste de l'étudiant est vide

Vérifier que le portefeuille connecté est celui dont l'adresse a été indiquée dans le formulaire d'émission. Puis cliquer à nouveau sur **Charger mes diplômes**.

### Le résultat indique « Document différent »

Utiliser le PDF exact qui a été sélectionné lors de l'émission et vérifier que l'identifiant appartient bien à ce diplôme.

### Le QR ne s'ouvre pas sur un téléphone

Le QR renvoie vers l'adresse du site affichée dans le navigateur qui l'a généré. Si cette adresse est `localhost`, elle ne sera pas accessible depuis le téléphone sans configuration réseau supplémentaire.

## 10. Rappels de sécurité et de confidentialité

- Ne jamais saisir une clé privée ou une phrase de récupération dans le site. Seule MetaMask doit gérer ces secrets.
- Ne jamais utiliser les comptes Hardhat de démonstration avec de vrais fonds.
- Vérifier le réseau et le compte dans MetaMask avant toute transaction.
- Toute adresse, URI, empreinte, date et transaction écrite sur la blockchain est publique.
- Le PDF choisi pour l'émission ou la vérification est haché dans le navigateur ; il n'est pas téléversé par cette application.
- Le hash confirme l'intégrité du fichier par rapport à un enregistrement donné ; il ne prouve pas à lui seul l'identité civile du porteur.
