# Guide complet de DiplomaChain

## 1. Présentation du projet

DiplomaChain est une application décentralisée (dApp) qui permet à une institution autorisée d'enregistrer l'empreinte numérique d'un diplôme sur une blockchain, à un étudiant de consulter les diplômes associés à son adresse et à un tiers de vérifier publiquement qu'un fichier correspond à un diplôme enregistré et non révoqué.

Le projet comprend :

- un contrat intelligent Solidity, `DiplomaRegistry`, qui applique les règles et conserve les données de référence ;
- une application web React qui communique avec le contrat à l'aide d'ethers.js ;
- Hardhat pour compiler, tester et exécuter une blockchain locale ;
- des tests automatisés du contrat ;
- des scripts et de la documentation pour exécuter une démonstration et préparer un déploiement.

Le principe essentiel est de comparer l'empreinte SHA-256 du PDF reçu avec celle enregistrée lors de son émission. Le PDF n'est pas envoyé au contrat par l'application.

L'émetteur signe également un message EIP-712 liant le titulaire, l'émetteur, le hash du PDF, l'URI de métadonnées et un nonce. Le contrat vérifie cette signature avant d'accepter l'émission et conserve sa valeur avec le diplôme.

## 2. Les acteurs et leurs permissions

### Administrateur

L'administrateur détient le rôle OpenZeppelin `DEFAULT_ADMIN_ROLE`.

Il peut :

- autoriser une adresse institutionnelle avec `addIssuer` ;
- retirer l'autorisation d'une adresse avec `removeIssuer`.

Le script de déploiement désigne le compte qui déploie comme administrateur, puis lui attribue aussi le rôle d'émetteur initial pour faciliter la démonstration. Dans une utilisation réelle, il est préférable de séparer les comptes d'administration et d'émission.

### Institution émettrice

Une institution autorisée détient le rôle `ISSUER_ROLE`.

Elle peut :

- émettre un diplôme au nom d'une adresse étudiante ;
- révoquer un diplôme qu'elle a elle-même émis.

Le rôle ne permet pas à une institution de révoquer les diplômes d'une autre institution. L'administrateur du contrat peut retirer le rôle d'un émetteur compromis, mais cela ne supprime pas ses émissions déjà enregistrées.

### Étudiant

L'étudiant consulte les diplômes associés à son adresse Ethereum connectée et peut générer un QR code de vérification pour un diplôme.

Le contrat ne requiert pas que l'étudiant signe ou accepte l'émission. La liste est déterminée par l'adresse passée par l'institution lors de l'émission.

### Vérificateur

Un employeur, une administration ou toute autre personne peut vérifier un diplôme sans connecter de portefeuille. La vérification est une lecture publique du contrat et ne nécessite donc pas de transaction signée.

## 3. Architecture et circulation des données

### Éléments sur la blockchain

Pour chaque diplôme, le contrat conserve :

- l'empreinte SHA-256 du PDF (`diplomaHash`) ;
- l'adresse Ethereum du titulaire (`student`) ;
- l'adresse de l'émetteur (`issuer`) ;
- la date d'émission (`issuedAt`) ;
- l'état de révocation (`revoked`) ;
- le motif de révocation, s'il y en a un (`revocationReason`) ;
- l'URI fournie pour les métadonnées (`metadataURI`).
- la signature EIP-712 de l'institution (`signature`).

L'identifiant de diplôme (`diplomaId`) est calculé par le contrat. Il est notamment dérivé de l'adresse étudiante, du hash, de l'émetteur, du bloc, de l'horodatage et du nombre de diplômes déjà associés à l'adresse.

Le contrat émet également des événements afin que l'application et d'autres outils puissent retrouver les émissions et révocations.

### Éléments hors chaîne

- Le fichier PDF reste sur l'appareil de la personne qui le sélectionne. Le frontend calcule son hash dans le navigateur.
- Le contenu détaillé du diplôme et les autres métadonnées ne sont pas téléversés par cette application vers un serveur ou IPFS.
- Le champ `metadataURI` est seulement une chaîne fournie au contrat. Le contrat ne vérifie pas que l'URI est disponible ni qu'elle ne révèle pas de données confidentielles.

### Confidentialité : précaution importante

La blockchain est publique. Même si le nom du diplômé n'est pas inscrit en clair, l'adresse du titulaire, le hash, l'URI, les dates et les événements sont consultables publiquement. Une adresse Ethereum est pseudonyme, et non anonyme : si elle est associée à une personne, son historique peut être relié à cette personne.

Il ne faut donc pas mettre de nom, de date de naissance, de numéro étudiant, de PDF ou de métadonnées personnelles dans `metadataURI`, dans un événement ou dans une transaction. Une URI publique vers des métadonnées peut elle-même exposer des données. La révocation n'efface pas les données précédemment publiées.

## 4. Fonctionnement du contrat intelligent

Le contrat se trouve dans `contracts/DiplomaRegistry.sol`. Il utilise `AccessControl` d'OpenZeppelin pour les rôles et `ReentrancyGuard` sur la fonction d'émission. Il ne transfère pas de fonds et n'effectue pas d'appel externe.

Il utilise aussi `EIP712` et `ECDSA` d'OpenZeppelin pour produire un domaine de signature propre au contrat et récupérer l'adresse qui a signé le message typé.

### 4.1 Déploiement et rôles

Le constructeur reçoit l'adresse de l'administrateur et refuse l'adresse nulle. Il lui attribue `DEFAULT_ADMIN_ROLE`.

Le script `scripts/deploy.js` :

1. déploie le contrat avec le compte actif comme administrateur ;
2. attribue `ISSUER_ROLE` à ce même compte pour la démonstration ;
3. affiche l'adresse du contrat et l'identifiant du réseau ;
4. écrit l'adresse déployée dans `web/src/deployment.json`.

### 4.2 Autoriser un émetteur

`addIssuer(address issuer)` :

- est réservée à l'administrateur ;
- refuse l'adresse nulle ;
- accorde `ISSUER_ROLE` à l'adresse ;
- émet l'événement `IssuerAdded`.

### 4.3 Retirer un émetteur

`removeIssuer(address issuer)` :

- est réservée à l'administrateur ;
- refuse une adresse qui ne possède pas actuellement `ISSUER_ROLE` ;
- retire le rôle ;
- émet l'événement `IssuerRemoved`.

Le retrait empêche les nouvelles émissions et révocations par ce compte. Il ne réécrit pas et n'efface pas l'historique déjà enregistré.

### 4.4 Émettre un diplôme

`issueDiploma(student, diplomaHash, metadataURI, signature)` :

1. vérifie que l'appelant possède `ISSUER_ROLE` ;
2. refuse l'adresse étudiante nulle, un hash nul, une URI vide et un hash de PDF déjà utilisé ;
3. prend le nonce courant de l'émetteur et vérifie la signature EIP-712 couvrant le titulaire, l'émetteur, le hash, le hash de l'URI et ce nonce ;
4. exige que l'adresse récupérée de la signature soit l'émetteur appelant ;
5. calcule un identifiant unique, conserve les données et la signature, incrémente le nonce et ajoute l'identifiant à la liste du titulaire ;
6. émet l'événement `Issued` contenant l'identifiant, les adresses, le hash, l'URI et l'heure d'émission.

Le domaine de signature inclut le nom et la version du contrat, la chaîne et l'adresse du contrat : une signature préparée pour un autre déploiement ou réseau ne doit donc pas être réutilisable ici. Le nonce par émetteur empêche de rejouer une signature déjà acceptée.

Un hash ne peut être émis qu'une fois, même si le premier diplôme associé est ensuite révoqué. Une correction nécessite donc un nouveau fichier dont le contenu produit un hash différent.

### 4.5 Révoquer un diplôme

`revokeDiploma(diplomaId, reason)` :

- exige que le diplôme existe et que l'appelant détienne `ISSUER_ROLE` ;
- vérifie que l'appelant est l'émetteur original du diplôme ;
- refuse une nouvelle révocation si le diplôme est déjà révoqué ;
- exige un motif non vide ;
- marque le diplôme comme révoqué, conserve le motif et émet `Revoked`.

Les motifs de la dApp sont « Erreur de saisie », « Fraude » et « Plagiat ». Ils sont enregistrés publiquement. Le contrat accepte en réalité toute chaîne non vide, pas uniquement ces trois choix.

### 4.6 Vérifier un diplôme

`verify(diplomaId, diplomaHash)` est une fonction de lecture publique. Elle renvoie un statut, l'adresse de l'émetteur et la date d'émission.

| Valeur du statut | Nom dans le contrat | Signification |
|---|---|---|
| `0` | `NotFound` | Identifiant absent |
| `1` | `Valid` | Identifiant connu, hash correspondant et diplôme non révoqué |
| `2` | `Revoked` | Hash correspondant, mais diplôme révoqué |
| `3` | `HashMismatch` | Identifiant connu, mais hash différent |

Le contrat vérifie le hash avant l'état de révocation. Si le hash soumis ne correspond pas, le résultat est `HashMismatch`, même si l'enregistrement est révoqué.

### 4.7 Lire un diplôme et la liste d'un titulaire

- `getDiploma(diplomaId)` renvoie les données conservées pour un identifiant existant.
- `getStudentDiplomas(student)` renvoie les identifiants associés à une adresse.

Ces fonctions ne sont pas privées à l'usage de l'étudiant : elles sont lisibles par toute personne qui interagit avec le contrat.

### 4.8 Événements

- `Issued` sert à retrouver les émissions.
- `Revoked` sert à retrouver les révocations et leurs motifs.
- `IssuerAdded` et `IssuerRemoved` tracent les changements d'émetteurs.

Les événements de transaction sont publics et persistants sur le réseau. L'interface Historique affiche les événements `Issued` et `Revoked`, mais pas la liste des changements de rôles.

## 5. Fonctionnement de l'application web

L'application est dans `web/` et utilise React, Vite et ethers.js. Elle comporte quatre espaces accessibles depuis la barre supérieure : Vérifier, Institution, Étudiant et Historique.

### 5.1 Connexion du portefeuille

Le bouton « Connecter » demande à MetaMask, ou à un portefeuille compatible, l'autorisation de lire l'adresse sélectionnée. L'application crée ensuite un signer ethers.js et un contrat connecté à ce signer.

Elle consulte les rôles `ISSUER_ROLE` et `DEFAULT_ADMIN_ROLE` de l'adresse :

- un émetteur voit les commandes d'émission et de révocation activées ;
- l'administrateur voit en plus la gestion des émetteurs ;
- une adresse sans ces rôles peut toujours utiliser l'espace de vérification publique.

Une émission demande deux validations MetaMask : signer le message EIP-712 sans publier de transaction, puis confirmer la transaction d'émission et son gas. Une révocation ou une gestion des rôles demande une confirmation de transaction. Connecter un portefeuille ne donne aucun rôle en soi.

### 5.2 Espace Institution : émission

Le formulaire demande :

1. l'adresse Ethereum du titulaire ;
2. un PDF ;
3. une URI de métadonnées facultative.

Au clic sur le bouton d'émission :

1. le navigateur lit les octets du PDF sélectionné ;
2. la Web Crypto API calcule son SHA-256 localement ;
3. ethers.js convertit le résultat en hash `bytes32` ;
4. la dApp lit le nonce courant de l'émetteur et prépare les données typées EIP-712 ;
5. MetaMask demande à l'émetteur de signer ces données ; cette signature est liée au réseau, au contrat et aux informations du diplôme ;
6. la dApp transmet adresse, hash, URI et signature au contrat ;
7. MetaMask demande de confirmer la transaction et le paiement du gas ;
8. le contrat vérifie la signature avant l'émission ; après confirmation, l'application lit `Issued` et affiche le `diplomaId`.

Si l'URI est laissée vide dans l'interface, le frontend utilise `offchain://metadata`. Cela ne téléverse ni ne crée réellement de métadonnées hors chaîne.

La sélection de fichier n'est pas un téléversement : le PDF n'est pas envoyé au contrat ni à un serveur par cette fonction.

### 5.3 Espace Institution : révocation

Le formulaire demande l'identifiant du diplôme et un motif. Après confirmation dans MetaMask, l'application appelle `revokeDiploma`. La transaction échoue si l'adresse connectée n'est pas l'émetteur original, si elle n'a pas le rôle requis, si le diplôme n'existe pas, si le motif est vide ou s'il est déjà révoqué.

### 5.4 Gestion des émetteurs

Cette section est visible seulement après connexion d'un compte administrateur. Elle permet de saisir une adresse et :

- de l'autoriser comme émetteur ;
- de lui retirer son rôle d'émetteur.

Chaque action est une transaction MetaMask et est exécutée par le contrat, qui vérifie lui-même les permissions. Cacher un bouton dans l'interface n'est pas une mesure de sécurité suffisante à lui seul : le contrôle déterminant est celui du contrat.

### 5.5 Espace Étudiant

Le bouton « Charger mes diplômes » utilise l'adresse du portefeuille connecté comme adresse étudiante :

1. il lit la liste des IDs avec `getStudentDiplomas` ;
2. il charge chaque enregistrement avec `getDiploma` ;
3. il affiche l'état, l'ID abrégé, l'émetteur et, en cas de révocation, le motif.

Cette interface n'offre pas de champ pour consulter une autre adresse. Le contrat, lui, permet à toute personne de lire une liste si elle connaît l'adresse.

### 5.6 QR code

Le bouton QR construit une URL contenant `diplomaId` et le hash du diplôme, puis génère une image QR. Lorsqu'on ouvre cette URL dans la dApp, les champs de vérification sont préremplis.

Le QR code ne contient pas le PDF et ne prouve pas à lui seul qu'un diplôme est valide : la page doit encore interroger le contrat. L'application génère le QR, mais n'intègre pas de fonction caméra pour scanner un QR.

### 5.7 Vérificateur public

Pour vérifier, l'utilisateur fournit :

- l'identifiant du diplôme **et**
- soit le PDF reçu, soit le hash SHA-256.

La page calcule le hash du PDF dans le navigateur si un fichier est choisi, puis appelle la fonction de lecture `verify`. Aucun portefeuille n'est requis. Elle affiche un résultat correspondant au statut et, pour un diplôme trouvé, l'émetteur abrégé et la date.

Interprétation :

- **Valide** : cet identifiant correspond à ce fichier et l'enregistrement n'est pas révoqué ;
- **Document différent** : l'identifiant existe, mais le fichier ou hash fourni ne correspond pas ;
- **Révoqué** : le fichier correspond au hash d'un diplôme révoqué ;
- **Diplôme introuvable** : l'identifiant n'existe pas.

Le formulaire accepte également une saisie directe du hash. Le vérificateur doit cependant utiliser l'ID correspondant ; un hash seul n'est pas recherché globalement dans le contrat.

### 5.8 Historique

L'onglet Historique recherche les événements `Issued` et `Revoked` depuis le bloc zéro jusqu'au dernier bloc, puis les trie par numéro de bloc décroissant. Il affiche le type d'événement, l'ID du diplôme et le numéro du bloc.

Sur un grand réseau, une recherche complète depuis le bloc zéro peut être lente ou limitée par le fournisseur RPC. Il n'y a pas actuellement de pagination, de filtre par institution ou de service d'indexation externe.

## 6. Installation et démarrage local

Prérequis : Node.js et npm installés.

Depuis PowerShell, se placer dans le dossier du projet :

```powershell
Set-Location "C:\Users\hp\Documents\Inge\ING 3 ANNEE\Blockchain\projet"
```

À la première installation :

```powershell
npm install
npm --prefix web install
```

Ouvrir trois terminaux PowerShell dans ce dossier.

**Terminal 1 — blockchain Hardhat :**

```powershell
npm run node
```

Laisser le terminal actif. Hardhat affiche des comptes et des clés de test. Ces clés sont publiquement connues et ne doivent être utilisées que sur ce réseau local.

**Terminal 2 — déploiement :**

```powershell
npm run deploy:local
```

Cette commande déploie le contrat sur le nœud local, accorde le rôle d'émetteur au déployeur et écrit l'adresse du contrat dans `web/src/deployment.json`. Si le nœud est redémarré, il repart avec une chaîne vide : il faut redéployer le contrat.

**Terminal 3 — frontend :**

```powershell
npm run web
```

Ouvrir `http://localhost:5173`.

### Configurer MetaMask en local

Ajouter un réseau personnalisé avec :

- nom : `Hardhat Local` ;
- RPC : `http://127.0.0.1:8545` ;
- Chain ID : `31337` ;
- symbole : `ETH`.

Importer dans MetaMask un compte de test affiché par le terminal Hardhat. Pour la démonstration, utiliser le compte indiqué comme administrateur et émetteur au déploiement. Ne jamais utiliser ses clés de test sur Sepolia ou le réseau principal.

## 7. Tests, compilation et couverture

Les commandes principales sont :

```powershell
npm run compile
npm run test
npm run coverage
npm run build:web
```

Les tests vérifient notamment :

- l'administrateur et l'émetteur initial des scénarios de test ;
- l'émission, l'événement et la liste du titulaire ;
- l'enregistrement de la signature de l'émetteur et le refus d'une signature qui ne correspond pas au hash présenté ;
- le rejet d'une émission par une adresse non autorisée ;
- les paramètres invalides ;
- les statuts valide, hash différent, introuvable et révoqué ;
- les droits de révocation et le rejet d'une seconde révocation ;
- l'ajout et le retrait d'un émetteur.

Lors de la validation de cette version, la suite comptait 7 tests réussis et la couverture mesurée était d'environ 96,77 % des instructions, 97,22 % des lignes et 90 % des fonctions. Les résultats peuvent varier selon les changements ultérieurs.

## 8. Déploiement sur Sepolia

Le projet peut être configuré pour Sepolia à l'aide de Hardhat :

1. Copier `.env.example` vers `.env` et renseigner `SEPOLIA_RPC_URL` et `PRIVATE_KEY` avec les valeurs d'un compte de test dédié.
2. Financer ce compte avec des Sepolia ETH de test.
3. Lancer :

```powershell
npm run deploy:sepolia
```

4. Renseigner l'adresse du contrat et le RPC dans `web/.env` :

```env
VITE_CONTRACT_ADDRESS=0xADRESSE_DU_CONTRAT
VITE_RPC_URL=https://URL_RPC_SEPOLIA
```

5. Redémarrer Vite après modification des variables `VITE_*`.
6. Connecter MetaMask à Sepolia et accorder le rôle émetteur aux comptes nécessaires avec le compte administrateur.

Ne jamais versionner `.env`, une clé privée ou une phrase de récupération. Le déploiement Sepolia n'est pas effectué automatiquement lors du démarrage du frontend.

## 9. Structure des fichiers

| Chemin | Rôle |
|---|---|
| `contracts/DiplomaRegistry.sol` | Contrat intelligent et règles métier |
| `test/DiplomaRegistry.test.js` | Tests du contrat |
| `scripts/deploy.js` | Déploiement et écriture de l'adresse frontend |
| `hardhat.config.js` | Configuration Solidity, Hardhat et réseaux |
| `web/src/App.jsx` | Interfaces et appels au contrat |
| `web/src/styles.css` | Présentation responsive |
| `web/src/deployment.json` | Adresse et réseau du dernier déploiement |
| `README.md` | Démarrage rapide |
| `SECURITY.md` | Résumé de l'analyse de sécurité |

## 10. Erreurs fréquentes

### Le frontend indique que le contrat n'est pas configuré ou ne répond pas

Vérifier que le nœud Hardhat tourne, que `npm run deploy:local` a été exécuté après le démarrage du nœud et que `web/src/deployment.json` contient une adresse non vide. En cas de redémarrage du nœud, redéployer.

### MetaMask indique un mauvais réseau ou une erreur de chaîne

Sélectionner le réseau Hardhat Local avec l'URL RPC et le Chain ID indiqués ci-dessus. L'adresse du contrat local n'est pas celle du contrat déployé sur Sepolia.

### L'émission ou la révocation est refusée

Vérifier le compte sélectionné dans MetaMask, son rôle, le solde de gas local, l'adresse étudiante, le fichier, le motif et le réseau. Une institution ne peut révoquer que ses propres diplômes.

### Le PDF est signalé comme différent

Le hash porte sur les octets exacts du fichier. Un PDF réexporté, optimisé, signé ou modifié peut avoir un hash différent même si son apparence semble identique. Vérifier qu'il s'agit du fichier original émis et que l'ID saisi correspond.

### La liste étudiante est vide

Connecter l'adresse qui a été utilisée comme titulaire lors de l'émission, puis recharger la liste. Une adresse différente aura une liste différente.

## 11. Limites actuelles et évolutions envisageables

- Les données du diplôme et les métadonnées lisibles ne sont pas hébergées par cette application ; le champ URI reste à intégrer à une véritable solution de stockage hors chaîne si nécessaire.
- Le QR code est généré, mais le scan par caméra n'est pas implémenté.
- La liste et l'historique sont chargés directement depuis le contrat, sans indexeur ni pagination.
- La recherche d'événements commence au bloc zéro et peut ne pas convenir à une chaîne très utilisée.
- L'interface étudiant consulte le compte connecté ; elle ne fournit pas de recherche de titulaire.
- L'application ne propose pas de fonction de rotation automatique des clés. L'administrateur doit retirer l'ancien rôle et autoriser une nouvelle adresse.
- Aucun rôle d'urgence ne permet à l'administrateur de révoquer les diplômes d'un émetteur retiré. La procédure en cas de compromission doit donc être définie par l'institution.
- La vérification authentifie la correspondance du fichier avec un enregistrement donné ; elle ne prouve pas à elle seule l'identité civile du porteur ni la légitimité de l'institution.
- Les données historiques on-chain ne peuvent pas être supprimées. Les adresses et URI peuvent constituer des données identifiantes lorsqu'elles sont reliées à une personne.

## 12. Scénario complet pour une démonstration

1. Démarrer Hardhat, déployer le contrat et connecter le compte administrateur/émetteur.
2. Dans Institution, saisir l'adresse d'un deuxième compte comme titulaire et sélectionner un PDF.
3. Émettre le diplôme et conserver l'ID affiché.
4. Dans Vérifier, saisir cet ID et sélectionner le même PDF : le résultat attendu est « Valide ».
5. Sélectionner un autre PDF avec le même ID : le résultat attendu est « Document différent ».
6. Connecter dans MetaMask le compte titulaire, ouvrir Étudiant, charger ses diplômes et générer un QR.
7. Scanner le QR avec un appareil externe ou ouvrir son URL dans un navigateur, puis vérifier que les champs sont préremplis.
8. Reconnecter l'émetteur, révoquer le diplôme avec un motif.
9. Refaire la vérification avec l'ID et le PDF original : le résultat attendu est « Révoqué ».
10. Ouvrir Historique pour afficher les événements d'émission et de révocation.

Ce scénario démontre le cycle complet émission → vérification → détection d'un fichier différent → révocation → traçabilité.
