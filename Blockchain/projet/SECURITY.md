# Analyse de sécurité

## Confidentialité et RGPD

Le contrat ne contient aucun nom, prénom, date de naissance ni contenu du diplôme. Il ne contient que des hash, adresses Ethereum, dates, URI de métadonnées et statuts. Les fichiers PDF et métadonnées détaillées doivent être conservés hors chaîne.

L’immuabilité du registre entre en tension avec un droit à l’effacement. Cette architecture limite les données personnelles on-chain, tandis que les métadonnées hébergées hors chaîne peuvent être supprimées ou rendues privées. Une suppression définitive du PDF ne retire pas son empreinte publique déjà enregistrée.

## Intégrité

SHA-256 transforme le contenu complet du PDF en empreinte déterministe de 32 octets. Toute modification du fichier produit normalement une empreinte différente. Il faut néanmoins valider simultanément l’ID, l’émetteur, la date et le statut pour éviter une référence basée sur un faux identifiant.

L'institution signe aussi un message EIP-712 typé qui lie l'adresse du titulaire, son adresse d'émetteur, le hash du PDF, le hash de l'URI et un nonce. Le domaine EIP-712 lie la signature au nom/version du contrat, à l'identifiant de chaîne et à l'adresse du contrat. Le contrat récupère le signataire et refuse l'émission si celui-ci n'est pas l'émetteur autorisé. Le nonce s'incrémente à chaque émission réussie afin d'empêcher la réutilisation d'une signature.

## Contrôle d’accès

`DEFAULT_ADMIN_ROLE` gère les émetteurs. `ISSUER_ROLE` autorise l’émission et une institution ne peut révoquer que les diplômes qu’elle a elle-même émis. Le retrait d’un rôle n’efface pas les diplômes historiques.

## Cycle de vie des clés

En cas de compromission, l’administrateur retire le rôle de l’émetteur compromis, puis peut auditer les événements `Issued` et `Revoked`. Un nouvel émetteur est autorisé et les transactions litigieuses sont révoquées ou régularisées selon la procédure institutionnelle.

La signature EIP-712 est produite par le portefeuille de l'émetteur dans MetaMask. La signature est enregistrée avec le diplôme et reste publiquement lisible. Elle prouve que le compte correspondant a signé le message, pas que l'adresse appartient légalement à une institution.

## Révocation

Une erreur de saisie peut être corrigée par une nouvelle émission après révocation. Une fraude ou un plagiat entraîne une révocation durable, avec motif public. La révocation reste visible pour préserver la traçabilité.
