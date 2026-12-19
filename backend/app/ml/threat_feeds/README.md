# Local threat lists

Used by `/api/scan` next to VirusTotal, and on their own when VirusTotal cannot be reached.

| File | Contents |
| --- | --- |
| `phishing_domains.txt.gz` | Snapshot of 19 December 2026 of the active domains in [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (downloaded from https://phish.co.za/latest/phishing-domains-ACTIVE.txt; MIT licence, (c) Mitchell Krog, Nissar Chababy and Phishing.Database Contributors, full text in `phishing_domains.LICENSE.txt`, which must stay next to the list). We removed 4 entries containing an `@`, because they may be email addresses; do the same after updating the list. The other entries are unchanged. Real reports, so do not open these sites. It gets older every day and can contain mistakes. |
| `blocked_sites.csv` | Extra sites. Those marked `simulated` are invented for the demo: `.example` addresses cannot exist. |
| `known_bad_hashes.csv` | SHA-256 hashes of known-bad files. For now only two harmless test files, so real malware is recognised through VirusTotal. |
| `demo/simulated_malware_sample.txt` | **Simulated malware sample for demo.** A harmless text file whose hash is on the list. Upload it in the File tab of the Threat Scanner to show a detection. |
