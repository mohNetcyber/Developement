# DiplomaChain

Plateforme d’émission et de vérification de diplômes basée sur Ethereum.

Pour le fonctionnement détaillé de chaque fonctionnalité, les parcours utilisateur, l'architecture et les limites, consulter le [Guide complet](./GUIDE_COMPLET.md).

Pour les étapes d'utilisation du site (MetaMask, émission, vérification, QR code et historique), consulter le [Mode d'emploi du site](./GUIDE_UTILISATEUR.md).

Le rapport technique complet en LaTeX et son PDF compilé sont disponibles dans le dossier [rapport](./rapport/README.md).

## Fonctionnalités

- Contrat `DiplomaRegistry` sécurisé avec `AccessControl`
- Émission de diplômes par les seules adresses portant `ISSUER_ROLE`
- Signature EIP-712 du hash et des données du diplôme par le portefeuille de l'institution
- Révocation par l’émetteur ayant créé le diplôme
- Vérification publique par ID et empreinte SHA-256
- Interfaces institution, étudiant, vérificateur et historique
- QR code de vérification
- Aucun nom, prénom ou autre donnée personnelle enregistré en clair on-chain

## Architecture

- **On-chain** : hash SHA-256 du PDF, signature EIP-712, identifiant, adresse du titulaire, émetteur, date, statut et URI de métadonnées
- **Off-chain** : PDF original, métadonnées lisibles et fichiers IPFS éventuels
- **Frontend** : React + Vite + ethers.js
- **Blockchain locale** : Hardhat

## Installation

```bash
npm install
npm --prefix web install
cp .env.example .env
```

## Exécution locale

Terminal 1 :

```bash
npm run node
```

Terminal 2 :

```bash
npm run deploy:local
npm run web
```

Ouvrez `http://localhost:5173` et ajoutez le réseau Hardhat à MetaMask :

- RPC : `http://127.0.0.1:8545`
- Chain ID : `31337`

Les clés des comptes affichées par Hardhat peuvent être importées dans MetaMask uniquement pour la démonstration locale.

## Tests

```bash
npm run compile
npm run test
npm run coverage
```

L’objectif de couverture est d’au moins 80 % des fonctions du contrat.

## Déploiement Sepolia

1. Créez un fichier `.env` à partir de `.env.example`.
2. Ajoutez l’URL RPC Sepolia et une clé privée de démonstration financée.
3. Lancez :

```bash
npm run deploy:sepolia
```

4. Ajoutez dans `web/.env` :

```env
VITE_CONTRACT_ADDRESS=0x...
VITE_RPC_URL=https://sepolia.infura.io/v3/...
```

Ne commitez jamais `.env` ou une clé privée.

## Sécurité

- Seuls les administrateurs peuvent ajouter ou retirer des émetteurs.
- Seul l’émetteur ayant signé l’émission peut révoquer le diplôme correspondant.
- À l'émission, le contrat vérifie que la signature EIP-712 correspond au compte émetteur, au titulaire, au hash, à l'URI, au nonce, au réseau et à l'adresse du contrat.
- Chaque hash PDF ne peut être enregistré qu’une fois.
- Toutes les entrées publiques sont contrôlées.
- Le contrat utilise `ReentrancyGuard`, bien qu’il ne réalise aucun appel externe.
- La révocation conserve l’enregistrement pour la traçabilité : elle ne supprime aucune donnée.
- Le SHA-256 permet de détecter toute modification du fichier, mais ne constitue pas une preuve d’identité : il doit être associé à l’ID du diplôme vérifié.
- En cas de compromission d’une clé institutionnelle : retirer immédiatement son rôle, auditer les événements récents, émettre les diplômes légitimes à nouveau si nécessaire avec l’institution de secours et documenter la rotation.

## Jeu de démonstration

1. Déployer le contrat et connecter l’administrateur dans MetaMask.
2. Émettre un PDF à l’adresse d’un compte étudiant.
3. Conserver l’ID affiché dans l’interface institution.
4. Vérifier le PDF depuis l’onglet public.
5. Modifier ou remplacer le PDF et refaire la vérification.
6. Révoquer depuis l’onglet institution avec le motif attendu.

## Dépôt

Créez régulièrement des commits Git significatifs pour chaque membre du groupe.
