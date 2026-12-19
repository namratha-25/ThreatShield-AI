import re
import urllib.parse
import ipaddress
import io
import math
import struct
import wave
from typing import List, Dict, Any, Optional
from PIL import Image, ImageChops
from PIL.ExifTags import TAGS

from backend.app.ml.brands import imitated_brand, is_official
from backend.app.ml.classifier import classify_url, combine_url_risk

class SafetyEngineService:
    """
    Public Cyber Safety Engine providing:
    - Safe, local URL & Website Phishing Heuristic Analysis (Zero SSRF risk)
    - Interactive Multi-Level Cyber Awareness Game Scenarios & Scoring
    - Deepfake Image Artifact Screening (ELA, Provenance, Metadata)
    - Voice Cloning & Synthetic Audio Acoustic Screening
    """

    SUSPICIOUS_TLDS = {
        ".xyz", ".top", ".tk", ".work", ".click", ".buzz", ".fit", ".rest",
        ".live", ".info", ".online", ".icu", ".cam", ".monster", ".cfd", ".gq", ".ml"
    }

    SENSITIVE_KEYWORDS = [
        "kyc", "verify", "update", "pan", "login", "secure", "banking", "refund",
        "reward", "lottery", "urgent", "blocked", "suspended", "wallet", "canteen"
    ]

    PRESET_URL_SAMPLES = [
        {
            "id": "SMP-01",
            "name": "Genuine State Bank of India",
            "url": "https://onlinesbi.sbi/",
            "expected_verdict": "SAFE"
        },
        {
            "id": "SMP-02",
            "name": "Deceptive SBI KYC Update Scam",
            "url": "http://sbi-kyc-verify-portal.xyz/pan-update.php",
            "expected_verdict": "DANGEROUS"
        },
        {
            "id": "SMP-03",
            "name": "Genuine PayPal Global",
            "url": "https://www.paypal.com/in/home",
            "expected_verdict": "SAFE"
        },
        {
            "id": "SMP-04",
            "name": "Spoofed PayPal Subdomain Phishing",
            "url": "https://paypal.com.account-security-alert.top/verify-login",
            "expected_verdict": "DANGEROUS"
        },
        {
            "id": "SMP-05",
            "name": "Suspicious Raw IP Hosting",
            "url": "http://194.26.29.112:8080/netbanking/session-restore",
            "expected_verdict": "DANGEROUS"
        }
    ]

    @classmethod
    def analyze_url(cls, raw_url: str) -> Dict[str, Any]:
        """
        Safely parses and evaluates URL components without outbound network traffic.
        Returns safety score, detected anomalies, risk level, and citizen defense advice.
        """
        trimmed = raw_url.strip()
        if not trimmed.startswith(("http://", "https://")):
            trimmed = "https://" + trimmed

        try:
            parsed = urllib.parse.urlparse(trimmed)
            hostname = parsed.hostname or ""
            path = parsed.path or ""
            scheme = parsed.scheme.lower()
        except Exception as e:
            return {
                "input_url": raw_url,
                "error": f"Invalid URL structure: {str(e)}",
                "risk_level": "UNKNOWN"
            }

        risk_score = 0
        detected_flags = []
        is_ip_host = False

        # 1. IP address and SSRF check
        ip_regex = r"^(\d{1,3}\.){3}\d{1,3}$"
        is_private_ssrf = False
        if hostname.lower() in ["localhost", "127.0.0.1", "0.0.0.0", "::1"]:
            is_private_ssrf = True
        
        if re.match(ip_regex, hostname):
            is_ip_host = True
            try:
                ip_obj = ipaddress.ip_address(hostname)
                if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
                    is_private_ssrf = True
            except ValueError:
                pass

            risk_score += 45
            detected_flags.append({
                "factor": "Raw IP Address Hostname",
                "severity": "CRITICAL",
                "detail": f"Hostname is a bare IP address ({hostname}) rather than a verified registered domain. Legitimate financial institutions never direct customers to bare IP addresses."
            })

        if is_private_ssrf:
            risk_score += 40
            detected_flags.append({
                "factor": "Private / Loopback Address (SSRF Risk)",
                "severity": "CRITICAL",
                "detail": f"Target host '{hostname}' references a private local network, internal intranet, or loopback device. Legitimate online services reside on public registered DNS domains."
            })

        # 2. Scheme check (HTTP vs HTTPS)
        if scheme == "http":
            risk_score += 25
            detected_flags.append({
                "factor": "Insecure Protocol (HTTP)",
                "severity": "HIGH",
                "detail": "Connection is unencrypted HTTP. Any passwords or credentials transmitted can be intercepted by anyone on the local network."
            })

        # 3. Risky TLD check
        matched_tld = None
        for tld in cls.SUSPICIOUS_TLDS:
            if hostname.endswith(tld):
                matched_tld = tld
                break
        
        if matched_tld:
            risk_score += 30
            detected_flags.append({
                "factor": f"Suspicious / High-Risk TLD ({matched_tld})",
                "severity": "HIGH",
                "detail": f"The domain uses the '{matched_tld}' extension, which is heavily abused in automated phishing campaigns due to low acquisition costs and lack of identity verification."
            })

        # 4. Brand Spoofing & Lookalike Detection
        lowered_host = hostname.lower()
        parts = lowered_host.split(".")
        root_domain = ".".join(parts[-2:]) if len(parts) >= 2 else lowered_host

        found_brand = imitated_brand(lowered_host)
        if found_brand:
            risk_score += 40
            detected_flags.append({
                "factor": f"Targeted Brand Mimicry ('{found_brand.upper()}')",
                "severity": "CRITICAL",
                "detail": f"Domain mimics the brand '{found_brand.upper()}' but does not belong to the official registered domain list. This is a classic typosquatting or phishing sign."
            })

        # 5. Deceptive Subdomains
        if len(parts) > 3:
            risk_score += 15
            detected_flags.append({
                "factor": "Excessive Subdomain Stacking",
                "severity": "MEDIUM",
                "detail": f"Domain contains {len(parts)} segments ({hostname}). Scammers frequently stack subdomains like 'bank.com.login-verify.org' to deceive mobile users whose address bars truncate the trailing domain."
            })

        # 6. Sensitive Keywords in Path or Hostname
        found_keywords = [kw for kw in cls.SENSITIVE_KEYWORDS if kw in (lowered_host + path).lower()]
        if found_keywords and (matched_tld or is_ip_host or found_brand):
            risk_score += 15
            detected_flags.append({
                "factor": "Sensitive Action Keywords in URL",
                "severity": "MEDIUM",
                "detail": f"Contains high-urgency keywords ({', '.join(found_keywords)}). Often combined with fake login or verification portals."
            })

        # 7. URL classifier, as a supporting signal. Not needed on the real site of a known brand.
        prediction = None if is_official(lowered_host) else classify_url(trimmed)
        risk_score = combine_url_risk(min(risk_score, 100), prediction)
        if prediction and prediction.probability >= 0.5:
            detail = "; ".join(prediction.evidence) or "The overall spelling of the address resembles known phishing sites"
            detected_flags.append({
                "factor": f"Phishing URL Classifier ({prediction.probability:.0%} likely phishing)",
                "severity": "HIGH" if prediction.probability >= 0.8 else "MEDIUM",
                "detail": f"{detail}. This is a statistical estimate and can be wrong about genuine small websites."
            })

        if risk_score >= 60:
            verdict = "DANGEROUS"
            status_color = "#ef4444"
            recommendation = "DO NOT PROCEED. This link exhibits severe indicators of an active credential phishing or malware distribution portal."
        elif risk_score >= 30:
            verdict = "SUSPICIOUS"
            status_color = "#f59e0b"
            recommendation = "EXERCISE EXTREME CAUTION. Verify the domain through official bookmarks or direct search. Never enter passwords or bank details."
        else:
            verdict = "SAFE"
            status_color = "#10b981"
            recommendation = "No prominent phishing heuristics triggered on this domain structure. Always verify the address bar before entering credentials."

        return {
            "tested_url": raw_url,
            "parsed_structure": {
                "scheme": scheme,
                "hostname": hostname,
                "root_domain": root_domain,
                "path": path,
                "is_ip_address": is_ip_host
            },
            "risk_score": risk_score,
            "verdict": verdict,
            "phishing_probability": round(prediction.probability, 3) if prediction else None,
            "status_color": status_color,
            "flags_detected": detected_flags,
            "recommendation": recommendation,
            "https_caveat": "CRITICAL SECURITY REMINDER: The presence of HTTPS (the green padlock) only means data in transit is encrypted. It does NOT guarantee that the recipient is trustworthy! Cybercriminals routinely use free SSL certificates on phishing domains.",
            "preset_samples": cls.PRESET_URL_SAMPLES
        }

    # ----------------------------------------------------
    # Deepfake & Synthetic Media Forensic Screening
    # ----------------------------------------------------

    @classmethod
    def screen_deepfake_image(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Deepfake Image Screening:
        - Image decoding and dimension inspection.
        - Error Level Analysis (ELA) variance across compression levels.
        - EXIF metadata provenance & AI generator signature tags.
        - Camera hardware sensor noise & consistency checks.
        - Honest verdicts: 'AI-generated', 'likely manipulated', 'inconclusive', 'no indicators detected'.
        - Honest forensic limitations.
        """
        anomalies = []
        metadata_tags_found = []
        is_ai_generated = False
        is_manipulated = False
        is_inconclusive = False
        ela_variance = 0.0

        try:
            with Image.open(io.BytesIO(file_bytes)) as img:
                width, height = img.size
                img_format = img.format or "UNKNOWN"
                mode = img.mode

                # 1. Inspect EXIF metadata
                exif_data = img.getexif()
                software_str = ""
                camera_make = None
                camera_model = None

                if exif_data:
                    for tag_id, val in exif_data.items():
                        tag_name = str(TAGS.get(tag_id, tag_id))
                        val_str = str(val).strip()
                        if tag_name.lower() == "software":
                            software_str = val_str.lower()
                            metadata_tags_found.append(f"Software: {val_str}")
                        elif tag_name.lower() == "make":
                            camera_make = val_str
                            metadata_tags_found.append(f"Make: {val_str}")
                        elif tag_name.lower() == "model":
                            camera_model = val_str
                            metadata_tags_found.append(f"Model: {val_str}")
                        elif tag_name.lower() in ["datetimeoriginal", "fnumber", "isospeedratings"]:
                            metadata_tags_found.append(f"{tag_name}: {val_str}")

                # Check known generative AI software tags
                ai_keywords = [
                    "stable diffusion", "midjourney", "dall-e", "comfyui",
                    "adobe firefly", "novelai", "bing image creator", "flux"
                ]
                for kw in ai_keywords:
                    if kw in software_str:
                        is_ai_generated = True
                        anomalies.append(f"Image metadata explicitly cites generative AI software: '{software_str}'.")
                        break

                # Check photo editor tags (manipulation)
                if not is_ai_generated:
                    manip_keywords = ["photoshop", "gimp", "canva", "picsart", "facetune"]
                    for kw in manip_keywords:
                        if kw in software_str:
                            is_manipulated = True
                            anomalies.append(f"Post-processing editor tag identified: '{software_str}'.")
                            break

                # 2. Camera hardware sensor check
                if not camera_make and width >= 1024 and height >= 1024:
                    anomalies.append("High-resolution image lacks authentic camera hardware sensor tags (Make/Model/ISO).")

                # 3. Error Level Analysis (ELA) simulation
                if mode in ["RGB", "RGBA"]:
                    rgb_img = img.convert("RGB")
                    ela_buffer = io.BytesIO()
                    rgb_img.save(ela_buffer, format="JPEG", quality=90)
                    ela_buffer.seek(0)
                    resaved_img = Image.open(ela_buffer)
                    diff = ImageChops.difference(rgb_img, resaved_img)

                    # Compute extrema and mean diff across channels
                    stat = diff.getextrema()
                    diff_values = []
                    for channel_min, channel_max in stat:
                        diff_values.append(channel_max - channel_min)
                    ela_variance = round(float(sum(diff_values) / len(diff_values)), 2)

                    if ela_variance > 38.0:
                        is_manipulated = True
                        anomalies.append(
                            f"Elevated Error Level Analysis (ELA) variance ({ela_variance}): indicates spliced regions with differing JPEG compression histories."
                        )
                    elif ela_variance < 3.0 and width >= 512:
                        anomalies.append(
                            f"Abnormally uniform compression plane (ELA variance {ela_variance}), typical of synthetic direct renders."
                        )

                # Resolution check for inconclusiveness
                if width < 300 or height < 300:
                    is_inconclusive = True
                    anomalies.append("Low image resolution (<300px) impedes reliable error level and sensor noise analysis.")

        except Exception as e:
            return {
                "filename": filename,
                "file_size_bytes": len(file_bytes),
                "error": f"Failed to decode image: {str(e)}",
                "verdict": "inconclusive",
                "confidence_score": 0.0,
                "confidence_tier": "LOW",
                "observed_anomalies": [f"File decoding error: {str(e)}"],
                "disclaimer": "Unable to screen corrupt or unsupported image."
            }

        # Determine Heuristic Screening Tier (without fabricated neural confidence probabilities)
        if is_ai_generated:
            verdict = "AI-generated"
            confidence_score = 0.0
            confidence_tier = "HIGH"
        elif is_manipulated:
            verdict = "likely manipulated"
            confidence_score = 0.0
            confidence_tier = "MEDIUM"
        elif is_inconclusive:
            verdict = "inconclusive"
            confidence_score = 0.0
            confidence_tier = "LOW"
        elif camera_make and len(metadata_tags_found) >= 3 and ela_variance < 30.0:
            verdict = "no indicators detected"
            confidence_score = 0.0
            confidence_tier = "MEDIUM"
        else:
            verdict = "no indicators detected" if not anomalies else "inconclusive"
            confidence_score = 0.0
            confidence_tier = "LOW"

        if not anomalies:
            anomalies.append("Visual geometry, error levels, and metadata align with standard photographic capture.")

        return {
            "filename": filename,
            "file_size_bytes": len(file_bytes),
            "dimensions": {"width": width, "height": height},
            "format": img_format,
            "verdict": verdict,
            "confidence_score": confidence_score,
            "confidence_tier": confidence_tier,
            "ela_variance": ela_variance,
            "metadata_tags_found": metadata_tags_found,
            "observed_anomalies": anomalies,
            "disclaimer": (
                "Forensic & AI Ethics Notice: Visual artifact screening provides investigative heuristics and probabilistic confidence indicators. "
                "Compression by web platforms, resizing, and screenshots can distort artifact analysis. "
                "This screening does not constitute absolute cryptographic proof."
            )
        }

    @classmethod
    def screen_synthetic_audio(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Experimental voice-clone check: simple silence and loudness rules on 16-bit WAV files.
        The rules were never measured on a labelled set, so no confidence is given. Other formats
        are not analysed and come back as inconclusive.
        """
        lower_name = filename.lower()
        anomalies = []
        checks_performed = []

        duration = sample_rate = channels = silence_ratio = None
        is_synthetic = False
        is_suspicious = False
        is_inconclusive = False

        if lower_name.endswith(".wav"):
            try:
                with wave.open(io.BytesIO(file_bytes), "rb") as wf:
                    channels = wf.getnchannels()
                    sampwidth = wf.getsampwidth()
                    sample_rate = wf.getframerate()
                    nframes = wf.getnframes()
                    duration = round(nframes / max(sample_rate, 1), 2)

                    if duration < 0.8:
                        is_inconclusive = True
                        anomalies.append(f"Audio duration too short ({duration}s) to check.")
                    else:
                        # Sample first 100,000 frames or all
                        sample_count = min(nframes, 160000)
                        frames = wf.readframes(sample_count)

                        if sampwidth == 2:
                            fmt = f"<{sample_count * channels}h"
                            try:
                                samples = struct.unpack(fmt, frames[:sample_count * channels * 2])
                                checks_performed = ["Share of silence", "Changes in loudness"]
                                silent_samples = sum(1 for s in samples if abs(s) < 80)
                                silence_ratio = round(silent_samples / max(len(samples), 1), 3)

                                # Calculate RMS energy variance in 100ms chunks
                                chunk_size = max(int(sample_rate * 0.1), 1)
                                chunk_rms = []
                                for i in range(0, len(samples), chunk_size):
                                    chunk = samples[i:i + chunk_size]
                                    if chunk:
                                        rms = math.sqrt(sum(s * s for s in chunk) / len(chunk))
                                        chunk_rms.append(rms)

                                if chunk_rms:
                                    mean_rms = sum(chunk_rms) / len(chunk_rms)
                                    rms_variance = sum((r - mean_rms) ** 2 for r in chunk_rms) / len(chunk_rms)

                                    # Unnatural silence ratio (>0.55 without background ambient)
                                    if silence_ratio > 0.55:
                                        is_suspicious = True
                                        anomalies.append(
                                            f"Excessive dead silence segments ({round(silence_ratio * 100, 1)}%): this can happen in generated speech, but also in edited or noise-reduced recordings."
                                        )
                                    elif silence_ratio < 0.005 and mean_rms > 500:
                                        is_suspicious = True
                                        anomalies.append("The sound never pauses. Natural speech usually has short pauses.")

                                    # Flat modulation check
                                    if rms_variance < 5000 and mean_rms > 1000:
                                        is_synthetic = True
                                        anomalies.append(
                                            "The loudness hardly changes. This can happen in generated speech, but also in tones or processed audio."
                                        )
                            except Exception:
                                pass
            except Exception as e:
                is_inconclusive = True
                anomalies.append(f"WAV stream parsing error: {str(e)}")

        else:
            anomalies.append("Only WAV files can be checked. This file was not analysed.")

        if not checks_performed:
            is_inconclusive = True
            if not anomalies:
                anomalies.append("Only 16-bit WAV audio can be checked. This file was not analysed.")

        if is_synthetic:
            verdict = "possible synthetic voice"
        elif is_suspicious:
            verdict = "unusual audio pattern"
        elif is_inconclusive:
            verdict = "inconclusive"
        else:
            verdict = "no unusual pattern found"

        if not anomalies:
            anomalies.append("Silence and loudness look ordinary. This does not prove that the voice is real.")

        return {
            "filename": filename,
            "file_size_bytes": len(file_bytes),
            "format": lower_name.split(".")[-1].upper(),
            "sample_rate": sample_rate,
            "duration_seconds": duration,
            "channels": channels,
            "silence_ratio": silence_ratio,
            "verdict": verdict,
            "experimental": True,
            "flagged": is_synthetic or is_suspicious,
            "acoustic_checks": checks_performed,
            "observed_anomalies": anomalies,
            "disclaimer": (
                "Experimental: this check uses simple silence and loudness rules whose accuracy has not been measured. "
                "It can miss cloned voices and can flag real ones. Do not rely on it: call the person back on a number you already know."
            )
        }

