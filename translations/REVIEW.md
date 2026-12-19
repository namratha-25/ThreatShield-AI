# Telugu and Hindi: please check

A computer wrote these translations and no native speaker has checked them yet. The strings below are the ones we are least sure of.

**How to fix one:** find the key in `frontend/src/i18n/te.json` or `hi.json` (`room.xray` is `xray` inside `room`) and change the text. Leave `{{names}}` and `**stars**` as they are. Then tick it off here.

## Legal and official wording

These need the most care. A lawyer or police officer should confirm them too.

| OK? | Key | English | Telugu | Hindi | Question |
| --- | --- | --- | --- | --- | --- |
| ☐ | `safety.iHerebyDeclareThatTheParticulars` | I hereby declare that the particulars furnished above are true and complete to the best of my knowledge and belief. I authorize cybercrime law enforcement investigators to coordinate with banking entities, payment aggregators, and regulatory authorities for transaction freezing and evidentiary preservation. | నేను పైన ఇచ్చిన వివరాలు నాకు తెలిసినంతవరకు నిజమైనవి, పూర్తివి అని ప్రకటిస్తున్నాను. డబ్బును ఆపడానికి, ఆధారాలను భద్రపరచడానికి బ్యాంకులు, చెల్లింపు సంస్థలు, ప్రభుత్వ సంస్థలను సంప్రదించడానికి సైబర్ నేర దర్యాప్తు అధికారులకు అనుమతి ఇస్తున్నాను. | मैं घोषणा करता/करती हूँ कि ऊपर दी गई जानकारी मेरी जानकारी के अनुसार सही और पूरी है। पैसे रोकने और सबूत सुरक्षित रखने के लिए मैं साइबर अपराध जाँच अधिकारियों को बैंकों, भुगतान कंपनियों और सरकारी संस्थाओं से संपर्क करने की अनुमति देता/देती हूँ। | Legal declaration the citizen agrees to. The meaning must match the English exactly. |
| ☐ | `safety.mandatoryConsentDeclarationMustBeAccepted` | Mandatory consent declaration must be accepted to submit an official complaint. | అధికారిక ఫిర్యాదు పంపాలంటే కింది ప్రకటనను అంగీకరించాలి. | आधिकारिक शिकायत भेजने के लिए नीचे दी गई घोषणा स्वीकार करनी होगी। | Shown when the declaration is not ticked. |
| ☐ | `safety.ifThisTransactionOccurredWithinThe` | If this transaction occurred within the last 2 hours, dial **1930** immediately to request a temporary lien hold on the recipient bank account. | గత 2 గంటల్లోనే డబ్బు పోతే, వెంటనే **1930**కి కాల్ చేయండి. మోసగాడి బ్యాంక్ ఖాతాలో డబ్బును ఆపమని అడగండి. | अगर पैसे पिछले 2 घंटों में गए हैं, तो तुरंत **1930** पर कॉल करें और ठग के बैंक खाते में पैसे रुकवाने को कहें। | "Lien hold" became "ask them to stop the money". Is there a term the 1930 helpline uses? |
| ☐ | `values.referred_to_relevant_investigation_unit` | Referred to Relevant Investigation Unit | సంబంధిత విభాగానికి పంపారు | संबंधित विभाग को भेजा गया | Complaint status. |
| ☐ | `values.submitted_for_supervisory_review` | Submitted for Supervisory Review | పర్యవేక్షకుల సమీక్షకు పంపారు | पर्यवेक्षक की समीक्षा के लिए भेजा गया | Complaint status. |
| ☐ | `nav.citizenComplainant` | Citizen Complainant | ఫిర్యాదుదారు | शिकायतकर्ता | Telugu and Hindi drop "citizen". |
| ☐ | `values.supervisor` | Supervisor | పర్యవేక్షకులు | पर्यवेक्षक | Job title. Is the English word more familiar? |

## Names and slogans

We chose meaning over literal translation.

| OK? | Key | English | Telugu | Hindi | Question |
| --- | --- | --- | --- | --- | --- |
| ☐ | `brand.tagline` | DETECT • TRACE • PROTECT | గుర్తించు • పట్టుకో • కాపాడు | पहचानें • पता लगाएँ • बचाएँ | Slogan. The Telugu for "trace" (పట్టుకో) is closer to "catch". |
| ☐ | `nav.publicCyberSafety` | Public Cyber Safety | ప్రజా సైబర్ భద్రత | जन साइबर सुरक्षा | Portal name. |
| ☐ | `nav.platformHub` | Platform Hub | హోమ్ | होम | Translated as "Home". |
| ☐ | `nav.cyberDefense` | Cyber Defense | సైబర్ డిఫెన్స్ | साइबर डिफेंस | English word in local script. Same question for Forensics and Steganography. |
| ☐ | `nav.steganographyStudio` | Steganography Studio | స్టెగనోగ్రఫీ స్టూడియో | स्टेगनोग्राफी स्टूडियो | See above. |
| ☐ | `hub.containmentTab` | Containment Tab | కంటైన్‌మెంట్ ట్యాబ్ | कंटेनमेंट टैब | English word kept, because investigator screens still show it in English. |
| ☐ | `hub.step6Containment` | Step 6 • Containment | దశ 6 • అడ్డుకోవడం | चरण 6 • रोकथाम | Meaning used here: "stopping it". |

## Everyday words we borrowed or chose

Would someone with little English understand these?

| OK? | Key | English | Telugu | Hindi | Question |
| --- | --- | --- | --- | --- | --- |
| ☐ | `room.xray` | X-ray replay | ఎక్స్-రే రీప్లే | एक्स-रे रीप्ले | "X-ray" is a metaphor for looking inside a message. |
| ☐ | `room.flagsFound_other` | {{count}} red flags found | {{count}} రెడ్ ఫ్లాగ్‌లు కనిపించాయి | {{count}} खतरे के निशान मिले | Telugu keeps "red flag"; Hindi says "danger signs". |
| ☐ | `room.goldenTitle` | Golden hour | గోల్డెన్ అవర్ | गोल्डन आवर | "Golden hour" is kept in English. |
| ☐ | `scanner.confidence` | {{percent}}% confidence | {{percent}}% నమ్మకం | {{percent}}% भरोसा | How sure the scanner is. నమ్మకం / भरोसा can also mean "trust". |
| ☐ | `scanner.verdicts.unknown` | Not known | తెలియదు | पता नहीं | Scan result when a file is on no list. Must not sound like "safe". |
| ☐ | `scanner.samples.clean` | Scan a clean demo file | మంచి డెమో ఫైల్‌ను స్కాన్ చేయండి | सही डेमो फ़ाइल स्कैन करें | "Clean file" became "good" (Telugu) and "right" (Hindi). |
| ☐ | `values.critical` | Critical | చాలా ఎక్కువ | बहुत ज़्यादा | Highest risk level, shown as "very high". |
| ☐ | `values.impersonation` | Impersonation | వేరొకరిలా నటించడం | किसी और का रूप धरना | Pretending to be someone else. |
| ☐ | `values.deepfake_extortion_impersonation` | Deepfake Extortion / Impersonation | డీప్‌ఫేక్ బెదిరింపు | डीपफेक से धमकी | Complaint type, shortened to "deepfake threat". |
| ☐ | `quiz.presented` | This certificate is presented to | ఈ ధ్రువపత్రం అందుకున్నవారు | यह प्रमाणपत्र दिया जाता है | Telugu certificate says ధ్రువపత్రం, the buttons say సర్టిఫికెట్. Should both be the same? |
| ☐ | `quiz.download` | Download certificate (PDF) | సర్టిఫికెట్ డౌన్‌లోడ్ (PDF) | प्रमाणपत्र डाउनलोड करें (PDF) | See above. |

## Technical terms

Simplified or left in English.

| OK? | Key | English | Telugu | Hindi | Question |
| --- | --- | --- | --- | --- | --- |
| ☐ | `safety.bitsOfEntropy100` | {{entropy}} Bits of Entropy ({{score}}/100) | {{entropy}} బిట్ల ఎంట్రోపీ ({{score}}/100) | {{entropy}} बिट एंट्रॉपी ({{score}}/100) | "Entropy" is kept. Would "strength" be better? |
| ☐ | `safety.enterPassphraseToTest` | Enter passphrase to test... | పరీక్షించాల్సిన పాస్‌వర్డ్ రాయండి... | परखने के लिए पासवर्ड लिखें... | "Passphrase" became "password". |
| ☐ | `safety.criticalSsrfInternalIntranetHostBlocked` | CRITICAL SSRF / INTERNAL INTRANET HOST BLOCKED | లోపలి నెట్‌వర్క్ చిరునామా: అడ్డుకున్నాం (SSRF) | अंदरूनी नेटवर्क का पता: रोका गया (SSRF) | Simplified. |
| ☐ | `safety.flatCompressionPlanesInErrorLevel` | Flat compression planes in Error Level Analysis (<3.0 ELA) | ELA విలువ చాలా తక్కువగా ఉండడం (<3.0) | ELA का मान बहुत कम होना (<3.0) | Simplified. |
| ☐ | `safety.agreeOnAPrivateOfflineSecret` | Agree on a private, offline secret passphrase with close relatives (e.g., childhood pet's name). In any distress call demanding money, ask for the safe word. | మీ దగ్గరివారితో ఒక రహస్య పదాన్ని ముందే అనుకోండి (ఉదా. చిన్నప్పటి పెంపుడు జంతువు పేరు). డబ్బు అడిగే అత్యవసర కాల్ వస్తే ఆ పదం అడగండి. | अपने करीबी लोगों के साथ एक गुप्त शब्द पहले से तय करें (जैसे बचपन के पालतू का नाम)। पैसे माँगने वाली घबराहट भरी कॉल में वह शब्द पूछें। | "Passphrase" became "secret word". |

## Longer texts

Please also read these files once from start to end, in the language you are checking:

- `backend/app/content/quiz_questions.json`: quiz questions, explanations and tips. The Hindi is new.
- `backend/app/content/scam_room_scenarios.json`: scam room chats. The Hindi is new. Phrases under the flags must stay word for word the same as in the message, or the server will not start.
- `backend/app/i18n/messages.json`: scan reasons, errors and complaint updates. Leave `{names}` as they are.
- `backend/app/services/scam_digest.py` and `scam_alert_service.py`: the weekly alert and its email.

**Style we aimed for:** polite form (మీరు / आप), short sentences, and the common English words people already use (OTP, UPI, PIN, KYC, link).

**English on purpose:** the block-request letter in the scam room, because it goes to the bank. Investigator and admin screens are translated (R5 part 2). Sample data inside the simulators (log lines, IOC lists, mock nodes in the SOC workspace and the 12-stage form) stays English on purpose: it stands in for evidence, not for screen text.

## Police and admin screens (R5 part 2): please check

Job titles, divisions and forensic terms in the `values` section of `src/i18n/{te,hi}.json`:

| Check | Key | English | Why unsure |
| --- | --- | --- | --- |
| ☐ | `values.deep_carrier_steganalysis_ml_feature_scoring_hidden_payload_extraction` | Deep Carrier Steganalysis, ML Feature Scoring & Hidden Payload Extraction | Te/Hi have no common word for steganalysis; transliterated |
| ☐ | `values.chief_steganography_spectral_intelligence_analyst` | Chief Steganography & Spectral Intelligence Analyst | Rank and "spectral" wording |
| ☐ | `values.inspector_general_investigation_commander` | Inspector General & Investigation Commander | Police rank names differ by state |
| ☐ | `values.threat_intelligence_network_ingress_triage` | Threat Intelligence & Network Ingress Triage | Technical phrase, long |
| ☐ | `values.anomaly_detected`, `values.no_anomaly_found` | ANOMALY DETECTED / NO ANOMALY FOUND | "Anomaly" as అసాధారణత / विसंगति |

## Voice, guide and Help (R5 part 3): please check

New in `src/i18n/{te,hi}.json`: sections `voice`, `guide` and `modal`. Please read them once in the language you check.

| Check | Key | Why unsure |
| --- | --- | --- |
| ☐ | `voice.noVoice` | Tells the person to install a voice in the device settings; wording of "voice" (వాయిస్ / आवाज़) |
| ☐ | `voice.listen`, `voice.stop` | "వినండి" / "सुनें" as a button label |
| ☐ | `guide.citizen.s1`–`s5`, `guide.staff.s1`–`s5` | Whole guide text. Staff texts use "అధికారి" / "अधिकारी" for officer |
| ☐ | `guide.staff.s4` | SIMULATED / DEMO DATA stay English because the badges on screen are English |

Reading aloud needs a Telugu or Hindi voice on the device (Android and Windows have them; many Linux browsers do not).
In that case the screen shows `voice.noVoice` instead of failing.
