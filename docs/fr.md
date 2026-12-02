# Pushcut

Envoyez vos notifications [Pushcut](https://www.pushcut.io/) et lancez vos raccourcis iOS depuis Gladys : depuis une scène, depuis un bouton du tableau de bord, ou depuis le bouton d'une notification.

> Developed without the hardware: feedback welcome. Développée sans matériel : vos retours sont les bienvenus. Cette intégration a été écrite d'après l'API web officielle de Pushcut, sans compte Pushcut ; seul le refus d'une mauvaise clé a été vérifié auprès du vrai service. Dites-nous comment elle marche chez vous sur [GitHub](https://github.com/guim31/gladys-pushcut/issues).

## Ce que vous obtenez

- **Un appareil par notification Pushcut** définie dans l'appli, trouvé dans Découverte, avec un bouton poussoir qui l'envoie.
- L'action de scène **Envoyer une notification Pushcut** : une notification de l'appli, dont le titre, le texte, l'entrée, le lien, l'image, le son et les appareils iOS visés peuvent être remplacés pour cet envoi.
- L'action de scène **Lancer un raccourci Pushcut** : un raccourci ou une scène HomeKit lancé sur le serveur d'automatisation Pushcut, avec une entrée texte facultative.
- Le widget de tableau de bord **Pushcut** : état du compte, jusqu'à trois boutons de notification et un bouton **Lancer un raccourci** qui ouvre un court formulaire.

## Prérequis

- Gladys 5.2.0 ou plus récent, avec un accès à Internet : tout passe par le cloud de Pushcut (`api.pushcut.io`).
- L'appli Pushcut sur un iPhone ou un iPad, et une clé d'API (écran Compte de l'appli).
- Pour lancer des raccourcis : le **serveur d'automatisation** (Automation Server) de Pushcut en marche sur un appareil iOS, qui demande une offre Pushcut payante. Les notifications fonctionnent sans lui.
- L'usage de l'API web suit les offres et les limites de votre compte Pushcut.

## Configuration

1. Dans l'appli Pushcut, ouvrez **Compte** (Account), créez ou copiez une **clé d'API**.
2. Dans Gladys, collez-la dans **Clé d'API** et enregistrez. Le statut de connexion passe au vert quand Pushcut accepte la clé.
3. **Langue des textes de l'intégration** choisit la langue du nom des boutons d'envoi, fixé à l'ajout des notifications (français par défaut). Les messages des actions s'affichent dans la langue de chaque utilisateur de Gladys.
4. Le bouton **Vérifier la clé** liste les appareils iOS et les notifications du compte.

Définissez d'abord vos notifications dans l'appli Pushcut (titre, texte, son, actions…) : l'intégration les envoie, elle ne les crée pas.

## Les notifications dans Gladys

Ouvrez **Découverte** : chaque notification de l'appli est un appareil nommé « Pushcut <nom> ». Ajoutez celles que vous voulez utiliser. Chacune a un bouton poussoir qui envoie la notification telle que l'appli la définit.

L'API de Pushcut connaît une notification par son nom : la renommer dans l'appli crée un nouvel appareil dans Gladys, et l'ancien échoue avec « Pushcut ne connaît pas ce nom ».

## Scènes

**Envoyer une notification Pushcut** : choisissez la notification parmi les appareils ajoutés. Tout champ laissé vide garde ce que l'appli définit :

- **Titre**, **Texte** : remplacent les textes de la notification ; ils acceptent les variables de la scène.
- **Entrée des actions** : transmise au raccourci ou à l'action lancée depuis la notification.
- **Lien ouvert au toucher** : une adresse en `http://` ou `https://`.
- **Image** : l'adresse d'une image, ou le nom d'une image importée dans Pushcut.
- **Son** : un des sons de Pushcut.
- **Seulement ces appareils iOS** : noms tels que Pushcut les affiche, séparés par des virgules.

**Lancer un raccourci Pushcut** : un raccourci ou une scène HomeKit, par son nom exact, avec un texte d'entrée facultatif. Avec **Attendre le résultat**, Gladys attend jusqu'à 20 secondes le serveur d'automatisation : l'action échoue si le serveur est arrêté ou ne répond pas à temps. Sans cette option, Pushcut met seulement la demande en file.

Quand une action échoue, la scène en affiche la raison (clé refusée, nom inconnu, serveur arrêté…) et continue avec ses actions suivantes.

## Tableau de bord

Ajoutez le widget **Pushcut**. Ses réglages choisissent jusqu'à trois notifications affichées en boutons, et s'il faut afficher l'état du compte et le bouton **Lancer un raccourci**. Les boutons portent les noms donnés dans Gladys. Le formulaire de **Lancer un raccourci** demande quoi lancer, son nom et une entrée facultative.

## Limites

- Pushcut est un service cloud : sans accès à Internet, rien ne part.
- L'API de Pushcut ne donne pas la liste des raccourcis : leurs noms se saisissent à la main.
- Les actions en ligne (Pushcut qui rappelle Gladys) ne sont pas prises en charge.
- L'intégration vérifie la clé au démarrage, à l'enregistrement de la configuration, à l'affichage du widget (au plus toutes les 10 minutes), à chaque envoi, et toutes les 10 minutes tant que Pushcut est injoignable.

## Dépannage

- **Pushcut refuse la clé d'API** : recopiez-la depuis l'écran Compte de l'appli ; une clé supprimée cesse aussitôt de fonctionner.
- **Pushcut ne connaît pas ce nom** : la notification a été renommée ou supprimée dans l'appli. Relancez une découverte et utilisez le nouvel appareil.
- **Le serveur d'automatisation Pushcut ne tourne pas** : ouvrez Pushcut sur l'appareil iOS qui sert de serveur et démarrez l'Automation Server.
- Journaux : Intégrations → Pushcut → Journaux. La clé n'y est jamais écrite ; `LOG_LEVEL=debug` montre chaque requête.

## Crédits

Sans lien avec Pushcut. Pushcut est une marque de son propriétaire. Signalez les problèmes sur [GitHub](https://github.com/guim31/gladys-pushcut/issues).
