# Aufgaben

- [x] Separates Log-Passwort aus der normalen Oberfläche entfernt.
- [x] Neuer Sysadmin-Bereich: Dateien bearbeiten, System/Reload, Einstellungen
  und Protokolle sind durch das zusätzliche `sysadmin_password` geschützt.
  Passwortänderungen ausschließlich über geschütztes YAML; `log_password` wird
  für bestehende Konfigurationen als Übergang akzeptiert.
- [x] Upload/Import von CSV und Heute/Planung bleiben auf Admin-Ebene.

## Geplante Erweiterung: Authentifizierung, Benutzerverwaltung und gehostete Demo

Status: Konzept / noch nicht implementiert. Die bestehende lokale Anmeldung
bleibt der Standard. Ziel ist eine optionale, generische OIDC-Anbindung mit
Keycloak als bevorzugtem selbst betriebenem Identity Provider, ohne verpflichtende
Abhängigkeit von Keycloak, einer Datenbank oder einem externen Dienst für bestehende
On-Premises-Installationen. Siehe auch [Deployment](DEPLOYMENT.md).

### 1. Zugangsmodell

- [ ] Authentifizierung und Autorisierung voneinander trennen. Bestehende
  Access-, Admin- und Sysadmin-Berechtigungen zentral und serverseitig abbilden.
  Neue Authentifizierungsprovider sollen dieselben Berechtigungsprüfungen nutzen.
- [ ] Pro Zugangsebene einen Modus konfigurieren:
  - `none`: kein Login; ausschließlich für den operativen Dispatcher-Zugang
    in einem explizit freigegebenen, geschützten Intranet zulässig.
  - `local`: bisheriges Cortex-Login mit lokalem gemeinsamen Passwort
    und bestehender Session-Logik.
  - `oidc`: personenbezogene Anmeldung über einen OIDC-Provider.
  - `oidc_or_local`: beide Anmeldewege zulassen, aber ausschließlich nach
    ausdrücklicher Freigabe und mit identischen serverseitigen Zugriffsprüfungen.
    Lokalen privilegierten Zugang bei Bedarf auf ein getrenntes,
    geschütztes Administrationsnetz begrenzen.
- [ ] Bestehende Installationen ohne neuen Konfigurationsblock unverändert
  weiterbetreiben. Die bisherigen Flags `access_protection_enabled` und
  `admin_access_protection_enabled` sowie der separate
  `sysadmin_password` bleiben im Legacy-Modus kompatibel. Ein historisch
  deaktivierter Admin-Schutz darf nicht durch Migration plötzlich öffentlich
  freigeschaltet werden; in neuen Netzwerk-/Hosting-Profilen sind Admin- und
  Sysadmin-Authentifizierung verpflichtend.
- [ ] Konfiguration gegen unzulässige Kombinationen validieren; unbekannte
  oder fehlerhafte neue Modi dürfen niemals zu offenem Zugriff führen.

| Ebene | Berechtigungen |
|---|---|
| Dispatcher / Access | Live-Zuweisung und operative Ansicht / Zeitplan, keine Admin- oder Systemänderungen |
| Admin | Heute/Planung, Skills, Gewichte, Korrekturen und CSV-Import innerhalb der eigenen Installation |
| Sysadmin | Systemkonfiguration, Dateien/Backups, Logs, Reload und technische Verwaltung |

Die bestehenden Sonderregeln (z. B. separater Sysadmin-Zugang zu Logs)
müssen bei der Implementierung explizit erhalten oder bewusst migriert werden.
Eine normale Admin-Rolle verleiht keine Sysadmin-Rechte. Eine Keycloak-
Administratorrolle ist nicht automatisch eine Cortex-Sysadmin-Rolle.

### 2. Konfigurationsentwurf

Die folgenden Schlüssel sind ein Vorschlag, noch nicht von der Anwendung
unterstützt. Beispiel für eine Klinik mit offenem Dispatcher im geschützten
Intranet und personenbezogenen Admin-/Sysadmin-Konten:

```yaml
authentication:
  dispatcher: none
  admin: oidc
  sysadmin: oidc
  oidc:
    issuer_url: "https://auth.example.invalid/realms/clinic-a"
    client_id: cortex
    role_mapping:
      dispatcher: cortex_dispatcher
      admin: cortex_admin
      sysadmin: cortex_sysadmin
  local_recovery_enabled: false
```

| Einsatzprofil | Dispatcher | Admin | Sysadmin |
|---|---|---|---|
| Bestehende lokale Installation | wie bisher (none/local) | wie bisher (local/Legacy-Flag) | local |
| Kleine Klinik im geschützten Intranet | none oder local | local oder oidc | local oder oidc |
| Klinik mit SSO | none im geschützten Netz oder oidc | oidc | oidc |
| Internet-Demo / späterer SaaS-Betrieb | oidc | oidc | oidc |

Ein Internet-Demo-Profil darf keinen anonymen Dispatcher-Zugang haben.
Eine lokale Anmeldung wird nie automatisch als Fallback aktiviert, wenn der
OIDC-Provider nicht erreichbar ist.

### 3. OIDC und Keycloak

- [ ] OIDC-Integration mit einer etablierten Python-Bibliothek (z. B. Authlib)
  implementieren, statt eigene Token- oder Passwortlogik zu entwickeln.
  Authorization Code Flow mit PKCE, Discovery/JWKS, Prüfung von Signatur,
  Issuer, Audience, Ablaufzeit, State und Nonce berücksichtigen; Rücksprungziele
  strikt begrenzen. Secrets bleiben in lokaler Konfiguration bzw. Secret Store.
- [ ] Keycloak als optionalen separaten Dienst mit PostgreSQL betreiben,
  unabhängig von Cortex. Keycloak-Community-Version ist lizenzkostenfrei;
  Hosting, Wartung und Support sind separat zu kalkulieren.
- [ ] Reproduzierbare lokale Testinstallation (optional Docker Compose),
  Beispiel-Realm und Cortex-Client-Konfiguration bereitstellen; keine realen
  Zugangsdaten, Client-Secrets oder produktiven Realm-Exporte versionieren.
- [ ] Individuelle Benutzer, Gruppen, Rollen und MFA im Identity Provider
  verwalten; Cortex speichert keine AD- oder Keycloak-Passwörter.
- [ ] Rollen ausschließlich aus verifizierten, vorgesehenen Claims ableiten.
  Fehlende Rollen führen zur Zugriffsverweigerung, nicht zu Admin-Rechten.
  Benutzeridentität und klinischer Kontext für Audit-Einträge sicher zuordnen;
  anonymen/geteilten Zugriff entsprechend kennzeichnen. Keine Tokens,
  Passwörter oder unnötigen personenbezogenen Daten protokollieren.
- [ ] Session-Laufzeiten, Logout, Rollenentzug und erneute Authentifizierung
  für privilegierte Aktionen definieren und testen. MFA für privilegierte
  Benutzer im OIDC-Provider verbindlich vorsehen.
- [ ] Generische OIDC-Schnittstelle beibehalten, damit ein kundeneigener
  Identity Provider (z. B. Microsoft Entra ID) auch direkt genutzt werden kann.

### 4. Klinikbezogene AD-Anbindung und Mandantentrennung

- [ ] Pro Klinik ein eigenes Installationsprofil und bei Bedarf einen eigenen
  Realm bzw. eigenen Identity Provider konfigurieren. Keycloak-Master-Realm
  bleibt der technischen Keycloak-Administration vorbehalten.
- [ ] Klinik-AD über geschützte LDAP/LDAPS-Federation oder bestehendes
  SAML-/OIDC-Identitätsangebot der Klinik anbinden; Gruppen auf Cortex-Rollen
  abbilden, minimal erforderliche Lesezugriffe verwenden und mit der Klinik-IT
  abstimmen. Kein öffentlich erreichbares Klinik-LDAP voraussetzen.
  Bei externem Hosting bevorzugt vorhandene föderierte Identitätsdienste
  nutzen; andernfalls nur explizit vereinbarte private Netzanbindung.
- [ ] Optional für Domänen-Arbeitsplätze Kerberos/SPNEGO erproben: möglichst
  keine erneute Passwortabfrage nach bestehender Windows-Anmeldung, dennoch
  personenbezogene Authentifizierung. Alternativ reguläres SSO oder Passkeys.
- [ ] Fachliche Klinik-Admins dürfen keine globale Infrastruktur, fremden
  Realms oder fremde Installationen verwalten.
- [ ] Zunächst separate Cortex-Instanz pro Klinik bzw. Demo, jeweils eigene
  Konfiguration, Secrets und Laufzeitverzeichnisse (`data/`, `uploads/`,
  `logs/`). Realms allein gewährleisten keine Isolation der Cortex-Daten.
  Gemeinsamer Multi-Tenant-Betrieb erst nach gesondertem Design und Tests.

### 5. Ausfallsicherheit und lokaler Notfallzugang

- [ ] OIDC-Störungen dürfen keine ungeschützten oder höher privilegierten
  Zugänge öffnen. Verständliche Fehlermeldung; normale OIDC-Anmeldung
  verweigern, wenn keine gültige Authentifizierung vorliegt.
- [ ] Optionaler, standardmäßig deaktivierter lokaler Break-Glass-Zugang
  für technische Wiederherstellung: separate starke Zugangsdaten,
  nur über geschützten Administrationsweg (z. B. VPN), begrenzte Rechte
  und Laufzeit, dokumentierte Nutzung und anschließende Rotation.
  Keine automatische Aktivierung aufgrund eines Provider-Ausfalls.
- [ ] Weiterhin unabhängiges manuelles Rückfallverfahren für die klinische
  Arbeitsverteilung; Cortex/Identity Provider nicht zum alleinigen Mechanismus
  für zeitkritische Arbeitsabläufe machen.
- [ ] Keycloak-/PostgreSQL-Konfiguration, Datenbank und Secrets sichern;
  Wiederherstellung und Updates testen.

### 6. Gehostete Demo als erster SaaS-Prototyp

- [ ] Separater HTTPS-Web-Demonstrator mit synthetischen Dienstplänen,
  Personen, Zuweisungen und kontrolliertem Reset; keine klinischen Echtdaten.
- [ ] Zunächst günstigster geeigneter VPS (z. B. Hetzner) oder Python-Hosting
  mit Anbieter-HTTPS-Adresse für einen einfachen Funktionstest. Eigene Domain
  nicht erforderlich. Speicher, RAM, Neustarts und Anwendungskompatibilität
  prüfen; für die Keycloak-/PostgreSQL-Erprobung ausreichend RAM vorsehen.
- [ ] Cortex zunächst mit bestehendem Login in geschützter Testumgebung
  betreiben; anschließend optional OIDC aktivieren. Für den produktionsnahen
  Aufbau Cortex/Gunicorn, Keycloak, PostgreSQL und HTTPS-Reverse-Proxy mit
  getrenntem persistentem Speicher vorsehen.
- [ ] Eingeladene Demo-Benutzer für Dispatcher und bei Bedarf fachliche Admins
  anlegen. Sysadmin bleibt ausschließlich für den Betreiber. Demo-Admin-
  Funktionen (Import, Änderungen, Reset) begrenzen und auf Missbrauch prüfen.
- [ ] Keine öffentlichen Demo-Passwörter, keine offenen Probe-/Management-
  Endpunkte, keinen Flask-Debug-Server und keinen direkt exponierten
  Gunicorn-, Keycloak-Management- oder Datenbank-Port.
- [ ] Sicherheitsprüfung, Datenschutz-/Betreiberinformationen und Betriebsfreigabe
  vor Freischaltung im Internet. Klinisches Hosting und dauerhafter
  Produktivbetrieb erfordern separate Vereinbarungen gemäß EULA.

### 7. Implementierungsreihenfolge und Abnahme

- [ ] Bestehende Zugangskontrollen inventarisieren und zentralisieren;
  Tests für Bestandskonfigurationen unverändert bestehen lassen.
- [ ] Konfigurationsschema und rollenbezogene Modi einführen.
- [ ] OIDC-Anmeldung, Rollenmapping, Session-/Logout-Verhalten und Audit ergänzen.
- [ ] Keycloak-Demo-Realm mit synthetischen Benutzern, danach Klinik-SSO
  separat erproben.
- [ ] Automatisierte Tests aller Modi und Rollen, geschützter Seiten und APIs:
  direkte URL-Aufrufe, anonyme Dispatcher-Grenzen, fehlende/falsche Claims,
  abgelaufene Tokens, Rollenentzug, Logout, fehlerhafte Konfiguration,
  OIDC-Ausfall, lokaler Notfallzugang, CSRF, Session-Sicherheit und
  Isolation zwischen Installationen.
- [ ] Hosting-Härtung, Secret-Rotation, Rate Limits, Update- und
  Wiederherstellungsprozesse prüfen; keine Demo-Freigabe vor Abnahme.
- [ ] README, CONFIGURATION, API, ADMIN_GUIDE, DEPLOYMENT,
  Datenschutzvorlage und Third-Party Notices nach tatsächlicher Implementierung
  aktualisieren; genaue Abhängigkeiten und mitgelieferte Lizenzhinweise erfassen.

Referenz: [Keycloak-Dokumentation](https://www.keycloak.org/documentation),
[OIDC](https://openid.net/developers/how-connect-works/).
