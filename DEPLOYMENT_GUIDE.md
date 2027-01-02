# SVR Engineering – Production Backend & Permanent APK Signing Guide (v1.3.0)

## 1. Permanent Android Signing Keystore (Taaki APK update par uninstall na karna pade)

Ek baar apne computer par permanent keystore banayein:

```bash
keytool -genkeypair -v \
  -keystore svr-release.keystore \
  -alias svr_suite \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=SVR Engineering, OU=Workforce Suite, O=SVR Engineering, L=Gurugram, ST=HR, C=IN"

base64 -w 0 svr-release.keystore > keystore.b64
```

Ab GitHub repo → **Settings → Secrets and variables → Actions** mein ye 3 secrets add karein:
- `KEYSTORE_BASE64` → `keystore.b64` ka content
- `KEYSTORE_PASSWORD` → keystore password
- `KEY_PASSWORD` → key password

Iske baad `build-apk.yml` automatically aapka permanent keystore use karega, aur users bina purana app uninstall kiye direct update install kar payenge!

## 2. Firebase Rules, Storage & Cloud Functions Deploy

```bash
npm install -g firebase-tools
firebase login
firebase use <YOUR_FIREBASE_PROJECT_ID>

# Deploy upgraded Firestore & private Storage rules
firebase deploy --only firestore:rules,storage

# Build & deploy scheduled 10-minute auto-escalation + FCM push alerts
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions
```

## 3. Add Dedicated HR Users
Firestore Console mein `hrUsers/{lowercase_email}` document create karein:
```json
{
  "email": "hr@svrengineering.com",
  "fullName": "HR Officer",
  "status": "active"
}
```

## 4. Site GPS Geofence Configuration
Firestore Console mein `siteGeofences/{siteId}` document create karein:
```json
{
  "siteId": "site_sector18_plant",
  "siteName": "SVR Sector 18 Industrial Plant",
  "latitude": 28.4946,
  "longitude": 77.0895,
  "radiusMeters": 500
}
```
