# Aufgaben

- [x] Separates Log-Passwort aus der normalen Oberfläche entfernt.
- [x] Neuer Sysadmin-Bereich: Dateien bearbeiten, System/Reload, Einstellungen
  und Protokolle sind durch das zusätzliche `sysadmin_password` geschützt.
  Passwortänderungen ausschließlich über geschütztes YAML; `log_password` wird
  für bestehende Konfigurationen als Übergang akzeptiert.
- [x] Upload/Import von CSV und Heute/Planung bleiben auf Admin-Ebene.

## Geplante Erprobung (noch nicht implementiert)

- [ ] Separater HTTPS-Web-Demonstrator mit synthetischen Daten und kontrolliertem Reset.
- [ ] OIDC-Anbindung (z. B. Keycloak), individuelle Benutzer und serverseitige Rollenprüfung.
- [ ] Klinikbezogene Identitätsanbindung (z. B. AD/LDAP oder SAML/OIDC) und getrennte Laufzeitdaten je Installation.
- [ ] Sicherheitsprüfung und Betriebsfreigabe vor einem öffentlichen bzw. produktiven Hosting-Angebot.
