# Report rimozione Adobe - Mac

## Stato iniziale (prima di qualsiasi rimozione)

- Data: $(date)
- Disco `/`: 233Gi totali, 12Gi usati, **8.3Gi liberi** (60%)
- WordCraft.app in /Applications: **presente e intatta** (non toccata)

## Processi Adobe attivi (PID, nome, utente) — tutti Adobe, sicuri da fermare

| PID | Nome processo | Utente | Percorso |
|-----|---------------|--------|----------|
| 866 | Adobe Crash Processor | apple | /Library/Application Support/Adobe/Adobe Desktop Common/ADCUtils/CrashReporter/Adobe Crash Reporter.framework/Versions/A/Adobe Crash Processor.app/Contents/MacOS/Adobe Crash Processor |
| 1304 | AdobeIPCBroker | apple | /Library/Application Support/Adobe/Adobe Desktop Common/IPCBox/AdobeIPCBroker.app/Contents/MacOS/AdobeIPCBroker |
| 1338 | Adobe Desktop Service | apple | /Library/Application Support/Adobe/Adobe Desktop Common/ADS/Adobe Desktop Service.app/Contents/MacOS/Adobe Desktop Service |

Nessun processo LIA/porta 5000, Handy, MEGAsync toccato.

## App Adobe in /Applications/Utilities (proprietario root)

| Percorso | Dimensione |
|----------|------------|
| /Applications/Utilities/Adobe Application Manager | 964K |
| /Applications/Utilities/Adobe Creative Cloud | 256M |
| /Applications/Utilities/Adobe Installers | 16K |

Nessuna app creativa Adobe in /Applications (nessun Photoshop/Illustrator/Premiere).

## ~/Library/Application Support/Adobe — totale 4.1G

| Sottocartella | Dimensione |
|---------------|------------|
| Creative Cloud Libraries | 3.6G |
| Common | 267M |
| OOBE | 96M |
| ACPLocal | 44M |
| UXP | 34M |
| CoreSync | 20M |
| Acrobat | 7.3M |
| CameraRaw | 3.2M |
| Adobe Photoshop 2025 | 2.1M |
| AcroCef | 1.8M |
| Adobe Illustrator 30 | 1.4M |
| Adobe Illustrator 27 | 1.1M |
| Adobe Illustrator 26 | 1.1M |
| ACPLocal.Next | 324K |
| CEP | 296K |
| UPI | 172K |
| PMP | 108K |
| AIRobin 30.2.1 | 104K |
| AIRobin 29.1.0 | 104K |
| AIRobin 27.6.1 | 104K |
| AIRobin 26.3.1 | 104K |
| ExtensibilityLibrary | 84K |
| Sonar | 28K |
| RTTransfer | 28K |
| GUDE | 28K |
| com.adobe.ARMDCHelper | 20K |
| LogTransport2CC | 8.0K |
| PseudoFontsCache | 4.0K |
| PII | 4.0K |
| Premiere Pro | 0B |
| Linguistics | 0B |
| Fonts | 0B |
| Color | 0B |
| Adobe Photoshop 2023/2022/2021/2019 | 0B |
| Adobe PDF | 0B |

## /Library/Application Support/Adobe — totale 7.5G (proprietario root, serve sudo)

| Sottocartella | Dimensione |
|---------------|------------|
| CameraRaw | 2.0G |
| Premiere Pro | 1.6G |
| Acrobat | 1.3G |
| Adobe Photoshop 2025 | 561M |
| Adobe Desktop Common | 493M |
| Creative Cloud Libraries | 392M |
| CEP | 345M |
| Plug-Ins | 333M |
| MACPDFM | 209M |
| Installers | 150M |
| UXP | 88M |
| Color | 27M |
| Uninstall | 18M |
| Altre (minori) | ~150M |

## ~/Library/Preferences — voci com.adobe*

Adobe Camera Raw prefs, Adobe Illustrator settings, Photoshop 2025 Settings, Premiere Pro plist, com.Adobe.Common, com.adobe.Acrobat.Pro.plist, com.adobe.Photoshop.plist, com.adobe.PremierePro.25.plist, com.adobe.acc.*, com.adobe.illustrator.plist, com.adobe.mediabrowser.plist, com.adobe.crashreporter.plist (56K), ecc. (voci multiple elencate in fase di scansione).

## ~/Library/Logs — Adobe

| Percorso | Dimensione |
|----------|------------|
| ~/Library/Logs/Adobe | 14M |
| ~/Library/Logs/AdobeVulcan | 16K |
| ~/Library/Logs/CreativeCloud | 15M |
| ~/Library/Logs/com.adobe.crashreporter | 1.3M |

Totale log utente: ~30M

## LaunchAgents / LaunchDaemons Adobe

Utente ($HOME/Library/LaunchAgents):
- com.adobe.ccxprocess.plist

Sistema (/Library/LaunchDaemons):
- com.adobe.ARMDC.Communicator.plist
- com.adobe.ARMDC.SMJobBlessHelper.plist
- com.adobe.acc.installer.v2.plist

Sistema (/Library/LaunchAgents):
- com.adobe.ARMDCHelper.cc24aef4a1b90ed56a725c38014c95072f92651fb65e1bf9c8e43c37a23d420d.plist
- com.adobe.AdobeCreativeCloud.plist
- com.adobe.ccxprocess.plist

## Risultato finale (dopo rimozione)

- Disco `/`: 12Gi liberi (50%) — erano 8.3Gi → **+~3.7Gi liberati** (rimozione ~/Library/Application Support/Adobe 4.1G + log/pref utente)
- pgrep -i adobe: **vuoto** (nessun processo Adobe in esecuzione al momento della verifica)
- Residui utente ~/Library/Application Support/Adobe, ~/Library/Logs/Adobe|CreativeCloud, ~/Library/LaunchAgents Adobe, ~/Library/Preferences com.adobe*: **assenti (ok)**
- WordCraft.app in /Applications: **intatta (non toccata)**

## Voci RIMANENTE (sistema, proprietario root — sudo non disponibile, non rimosse per non forzare)

| Percorso | Dimensione | Motivo |
|----------|------------|--------|
| /Applications/Utilities/Adobe Creative Cloud | 256M | richiede sudo (root) |
| /Applications/Utilities/Adobe Application Manager | 964K | richiede sudo (root) |
| /Applications/Utilities/Adobe Installers | 16K | richiede sudo (root) |
| /Library/Application Support/Adobe | 7.5G | richiede sudo (root) |
| /Library/LaunchDaemons com.adobe.*.plist (3 voci) | — | richiede sudo (root) |
| /Library/LaunchAgents com.adobe.*.plist (3 voci) | — | richiede sudo (root) |

Nota: AdobeIPCBroker è rispawnato una volta (rilanciato da vulcan/Creative Cloud) ed è stato rifermo; potrebbe rispawnare finché restano i launch daemon/agenti di sistema e l'app Creative Cloud (nessuno sudo disponibile per rimuoverli).

- Creative Cloud Cleaner Tool: **NON usato, non scaricato**.
- LIA server porta 5000, Handy, MEGAsync, Chroma, agent_workspace: **NON toccati**.
