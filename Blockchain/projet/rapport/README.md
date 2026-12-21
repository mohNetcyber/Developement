# Rapport final DiplomaChain

`rapport.tex` est la source LaTeX et `rapport.pdf` la version compilée. Les schémas et captures intégrés au document se trouvent dans `images/`.

## Compilation

Depuis ce dossier, avec XeLaTeX installé :

```powershell
xelatex -interaction=nonstopmode -halt-on-error rapport.tex
xelatex -interaction=nonstopmode -halt-on-error rapport.tex
```

Le deuxième passage actualise la table des matières, la liste des figures et la liste des tableaux. Les références bibliographiques sont intégrées au fichier LaTeX.

Les résultats de tests et de couverture correspondent aux commandes `npm test` et `npm run coverage`. Les captures illustrent le réseau local de démonstration; aucune clé privée ni phrase de récupération ne doit être publiée.
