# Isola Piste — Application native Android

Application native Android (`me.grok.isola`) pour **Isola Piste** :
- Charge [https://isola.grok.me](https://isola.grok.me) en WebView plein écran accélérée matériellement (synchro temps réel avec les utilisateurs web, iPhone et Android).
- **Suivi GPS continu écran verrouillé** via `IsolaLocationService` (`ForegroundService` de type `location` avec `LocationManager` GPS + Network et `PARTIAL_WAKE_LOCK`).
- **Synchronisation directe avec `POST https://isola.grok.me/api/sessions`** en arrière-plan dès qu'une session de groupe est active.
- **Icône permanente dans la barre d'état** (à côté de l'heure et de la batterie) avec notification silencieuse et bouton rapide **« Arrêter »**.
- Support des liens d'invitation `https://isola.grok.me/?join=CODE` et du partage natif Android.

## Compiler en local

```bash
cd android-app
./gradlew assembleRelease
```

Pour signer avec un keystore persistant :
```bash
ISOLA_KEYSTORE_PATH=/chemin/vers/isola-release.jks \
ISOLA_KEYSTORE_PASSWORD=... \
ISOLA_KEY_ALIAS=isola-piste \
ISOLA_KEY_PASSWORD=... \
./gradlew assembleRelease
```
