import hashlib
import io
import math
from typing import Dict, Any, Optional, Tuple
from PIL import Image, UnidentifiedImageError


class SteganographyService:
    """
    Forensic Steganography & Structural File Carrier Analysis Service.
    
    Provides:
    1. Lossless LSB (Least Significant Bit) encode & decode for PNG/BMP images.
    2. Structural EOF (End-of-File) marker parsing for JPEG (0xFFD9), PNG (IEND), and GIF (0x3B).
    3. Shannon byte entropy measurement (0.0000 to 8.0000 bits/byte).
    4. Deterministic classification:
       - CLEAN
       - APPENDED_PAYLOAD
       - LSB_PAYLOAD
       - MODIFIED_IRRELEVANT_BYTES
       - MALFORMED_UNSUPPORTED
    5. In-memory ground-truth test fixture generator for 5 standard scenarios.
    6. Forensic methodology disclosures and limitations documentation.
    """

    MAGIC_HEADER = b"TSAI"  # ThreatShield-AI LSB framing header

    METHODOLOGY_DISCLOSURES = [
        "Lossless LSB analysis checks least-significant bit planes of uncompressed color channels (PNG, BMP). Lossy formats like JPEG degrade LSB data.",
        "Structural EOF parsing detects unauthorized payload bytes appended past valid format terminators (JPEG 0xFFD9, PNG IEND chunk, GIF 0x3B trailer).",
        "Shannon entropy measures information density (0-8 bits/byte); values > 7.9 indicate compressed or encrypted payload concealment.",
        "Forensic limitation: JPEG transform-domain (DCT) and frequency-domain steganography are outside the scope of this spatial LSB and EOF scanner."
    ]

    @staticmethod
    def calculate_shannon_entropy(file_bytes: bytes) -> float:
        """Calculates Shannon Entropy of binary byte stream (0.0000 to 8.0000 bits/byte)."""
        if not file_bytes:
            return 0.0
        byte_counts = [0] * 256
        for b in file_bytes:
            byte_counts[b] += 1
        
        entropy = 0.0
        total_len = len(file_bytes)
        for count in byte_counts:
            if count > 0:
                p = count / total_len
                entropy -= p * math.log2(p)
        return round(entropy, 4)

    @classmethod
    def encode_lsb_png(cls, image_bytes: bytes, secret_text: str) -> bytes:
        """
        Embeds a secret string into the least significant bits of an RGB PNG image.
        Uses 4-byte magic signature (b'TSAI') + 4-byte payload length prefix + UTF-8 payload.
        Returns the encoded PNG image bytes.
        """
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as e:
            raise ValueError(f"Failed to load carrier image: {str(e)}")

        payload_bytes = secret_text.encode("utf-8")
        header = cls.MAGIC_HEADER + len(payload_bytes).to_bytes(4, byteorder="big")
        full_stream = header + payload_bytes

        raw_bytes = bytearray(img.tobytes())
        max_capacity_bytes = len(raw_bytes) // 8

        if len(full_stream) > max_capacity_bytes:
            raise ValueError(
                f"Payload size ({len(full_stream)} bytes) exceeds carrier LSB capacity ({max_capacity_bytes} bytes)."
            )

        bits = []
        for byte in full_stream:
            for i in range(7, -1, -1):
                bits.append((byte >> i) & 1)

        for i, bit in enumerate(bits):
            raw_bytes[i] = (raw_bytes[i] & ~1) | bit

        encoded_img = Image.frombytes("RGB", img.size, bytes(raw_bytes))
        out_buf = io.BytesIO()
        encoded_img.save(out_buf, format="PNG")
        return out_buf.getvalue()

    @classmethod
    def decode_lsb_png(cls, image_bytes: bytes) -> Dict[str, Any]:
        """
        Extracts LSB payload from an image carrier.
        Checks for TSAI framing header or standard length-prefixed printable UTF-8 streams.
        """
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as e:
            return {
                "detected": False,
                "error": f"Image decode failure: {str(e)}"
            }

        raw_bytes = bytearray(img.tobytes())
        total_bits = len(raw_bytes)
        if total_bits < 64:  # At least 8 bytes of header needed
            return {"detected": False, "reason": "Carrier too small for LSB header"}

        # Extract first 64 bits (8 bytes: 4 magic + 4 length, OR 4 length + first 4 payload)
        header_bytes = bytearray(8)
        for byte_idx in range(8):
            val = 0
            for bit_idx in range(8):
                bit = raw_bytes[byte_idx * 8 + bit_idx] & 1
                val = (val << 1) | bit
            header_bytes[byte_idx] = val

        # Check for TSG1 magic with SHA-256 checksum
        if bytes(header_bytes[:4]) == b"TSG1":
            msg_len = int.from_bytes(header_bytes[4:8], byteorder="big")
            total_bytes = 8 + msg_len + 8
            if total_bytes * 8 <= total_bits:
                all_bytes = bytearray(total_bytes)
                all_bytes[:8] = header_bytes
                for byte_idx in range(8, total_bytes):
                    val = 0
                    base_offset = byte_idx * 8
                    for bit_idx in range(8):
                        bit = raw_bytes[base_offset + bit_idx] & 1
                        val = (val << 1) | bit
                    all_bytes[byte_idx] = val

                msg_bytes = bytes(all_bytes[8:8 + msg_len])
                file_chk = bytes(all_bytes[8 + msg_len:8 + msg_len + 8])
                exp_chk = hashlib.sha256(bytes(all_bytes[:8 + msg_len])).digest()[:8]
                if file_chk == exp_chk:
                    try:
                        payload_str = msg_bytes.decode("utf-8")
                        return {
                            "detected": True,
                            "framing": "TSG1_STRUCTURED_LSB",
                            "payload_length": msg_len,
                            "payload_preview": payload_str,
                            "payload_raw": msg_bytes,
                            "is_printable_text": True,
                            "checksum_verified": True
                        }
                    except UnicodeDecodeError:
                        return {
                            "detected": True,
                            "framing": "TSG1_STRUCTURED_LSB",
                            "payload_length": msg_len,
                            "payload_preview": f"[Binary stream: {msg_bytes[:32].hex()}]",
                            "payload_raw": msg_bytes,
                            "is_printable_text": False,
                            "checksum_verified": True
                        }

        # Check for TSAI magic
        if bytes(header_bytes[:4]) == cls.MAGIC_HEADER:
            payload_len = int.from_bytes(header_bytes[4:8], byteorder="big")
            max_possible = (total_bits - 64) // 8
            if 0 < payload_len <= max_possible:
                extracted = bytearray(payload_len)
                for byte_idx in range(payload_len):
                    val = 0
                    base_offset = 64 + (byte_idx * 8)
                    for bit_idx in range(8):
                        bit = raw_bytes[base_offset + bit_idx] & 1
                        val = (val << 1) | bit
                    extracted[byte_idx] = val
                try:
                    payload_str = extracted.decode("utf-8")
                    return {
                        "detected": True,
                        "framing": "TSAI_MAGIC_PREFIX",
                        "payload_length": payload_len,
                        "payload_preview": payload_str[:300],
                        "payload_raw": bytes(extracted),
                        "is_printable_text": True
                    }
                except UnicodeDecodeError:
                    return {
                        "detected": True,
                        "framing": "TSAI_MAGIC_PREFIX",
                        "payload_length": payload_len,
                        "payload_preview": f"[Binary stream: {extracted[:32].hex()}]",
                        "payload_raw": bytes(extracted),
                        "is_printable_text": False
                    }

        # Check for generic 4-byte length prefix (first 32 bits as length)
        generic_len = int.from_bytes(header_bytes[:4], byteorder="big")
        max_possible = (total_bits - 32) // 8
        if 4 <= generic_len <= min(max_possible, 16384):
            extracted = bytearray(generic_len)
            for byte_idx in range(generic_len):
                val = 0
                base_offset = 32 + (byte_idx * 8)
                for bit_idx in range(8):
                    bit = raw_bytes[base_offset + bit_idx] & 1
                    val = (val << 1) | bit
                extracted[byte_idx] = val
            try:
                payload_str = extracted.decode("utf-8")
                # Ensure high printable ASCII ratio (>85%) to avoid false positives on random LSBs
                printable_count = sum(1 for c in payload_str if 32 <= ord(c) <= 126 or c in "\r\n\t")
                if printable_count / len(payload_str) > 0.85:
                    return {
                        "detected": True,
                        "framing": "GENERIC_LENGTH_PREFIX",
                        "payload_length": generic_len,
                        "payload_preview": payload_str[:300],
                        "payload_raw": bytes(extracted),
                        "is_printable_text": True
                    }
            except UnicodeDecodeError:
                pass

        return {
            "detected": False,
            "reason": "No valid LSB steganographic header or length framing identified"
        }

    @classmethod
    def parse_eof(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Parses structural file format boundaries and identifies unauthorized appended trailing data.
        Supports JPEG (0xFFD9), PNG (IEND chunk), and GIF (0x3B).
        """
        lower_name = filename.lower()
        trailing_data_detected = False
        trailing_bytes_count = 0
        trailing_slice = b""
        marker_desc = ""

        if lower_name.endswith((".jpg", ".jpeg")):
            eoi_idx = file_bytes.rfind(b"\xff\xd9")
            if eoi_idx != -1 and (len(file_bytes) - eoi_idx - 2) > 0:
                trailing_data_detected = True
                trailing_bytes_count = len(file_bytes) - eoi_idx - 2
                trailing_slice = file_bytes[eoi_idx + 2:]
                marker_desc = "JPEG End-of-Image (EOI 0xFFD9)"
        elif lower_name.endswith(".png"):
            # PNG IEND chunk has signature: \x00\x00\x00\x00IEND\xaeB`\x82 (12 bytes)
            iend_idx = file_bytes.rfind(b"IEND\xaeB`\x82")
            if iend_idx != -1 and (len(file_bytes) - iend_idx - 8) > 0:
                trailing_data_detected = True
                trailing_bytes_count = len(file_bytes) - iend_idx - 8
                trailing_slice = file_bytes[iend_idx + 8:]
                marker_desc = "PNG IEND Chunk Terminator"
        elif lower_name.endswith(".gif"):
            eog_idx = file_bytes.rfind(b"\x3b")
            if eog_idx != -1 and (len(file_bytes) - eog_idx - 1) > 0:
                trailing_data_detected = True
                trailing_bytes_count = len(file_bytes) - eog_idx - 1
                trailing_slice = file_bytes[eog_idx + 1:]
                marker_desc = "GIF Trailer Marker (0x3B)"

        extracted_preview = None
        is_printable = False

        if trailing_data_detected and trailing_slice:
            # Check for printable string payload
            clean_text = "".join(chr(b) for b in trailing_slice[:512] if 32 <= b <= 126 or b in [10, 13, 9]).strip()
            if len(clean_text) >= 4:
                extracted_preview = clean_text[:300]
                is_printable = True
            else:
                extracted_preview = f"[Binary data: {trailing_slice[:32].hex()}]"
                is_printable = False

        return {
            "has_trailing": trailing_data_detected,
            "marker": marker_desc,
            "trailing_bytes_count": trailing_bytes_count,
            "trailing_slice": trailing_slice,
            "payload_preview": extracted_preview,
            "is_printable_text": is_printable
        }

    @classmethod
    def classify_carrier(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        End-to-end classification pipeline for digital evidence images.
        Categorizes carrier into:
        - CLEAN
        - APPENDED_PAYLOAD
        - LSB_PAYLOAD
        - MODIFIED_IRRELEVANT_BYTES
        - MALFORMED_UNSUPPORTED
        """
        sha256_hash = hashlib.sha256(file_bytes).hexdigest()
        md5_hash = hashlib.md5(file_bytes).hexdigest()
        file_size = len(file_bytes)
        entropy = cls.calculate_shannon_entropy(file_bytes)

        findings = []
        checks_performed = [
            "File Header & Structural Integrity Validation",
            "EOF Marker Boundary Analysis (JPEG FF D9, PNG IEND, GIF 3B)",
            "Lossless LSB Bit-Plane Decoding & Signature Verification",
            "Shannon Byte Entropy Density Measurement (0.0 - 8.0 bits/byte)",
            "Appended Payload Extraction & Printable ASCII Sanitization"
        ]
        method_desc = "Lossless LSB Bit-Plane & Structural EOF Marker Carrier Analysis"
        disclaimer_text = (
            "Heuristic Structural Screening: Forensic methodology notice: Steganography detection without a pristine ground-truth reference image is heuristic. "
            "No hidden payload was detected by structural and entropy heuristics if marked clean. "
            "This does not guarantee the carrier is free of JPEG transform-domain or spread-spectrum steganography, which are outside this scanner's spatial LSB/EOF scope."
        )

        # Step 1: Structural EOF Boundary Analysis
        eof_res = cls.parse_eof(file_bytes, filename)
        if eof_res["has_trailing"]:
            findings.append(
                f"Detected {eof_res['trailing_bytes_count']} trailing bytes appended past {eof_res['marker']}."
            )
            if eof_res["payload_preview"]:
                findings.append(f"Extracted trailing payload preview: '{eof_res['payload_preview'][:80]}'")
            
            confidence = "HIGH" if eof_res["is_printable_text"] else "MEDIUM"
            return {
                "classification": "APPENDED_PAYLOAD",
                "method": method_desc,
                "disclaimer": disclaimer_text,
                "is_suspicious": True,
                "anomaly_detected": True,
                "confidence_level": confidence,
                "extracted_payload_preview": eof_res["payload_preview"],
                "extraction_status": "EXTRACTED_TRAILING_EOF",
                "trailing_data_detected": True,
                "trailing_bytes_count": eof_res["trailing_bytes_count"],
                "lsb_anomaly_detected": False,
                "entropy": entropy,
                "findings": findings,
                "checks_performed": checks_performed,
                "methodology_disclosures": cls.METHODOLOGY_DISCLOSURES,
                "hashes": {"sha256": sha256_hash, "md5": md5_hash},
                "image_details": {
                    "format": "DETECTED_CARRIER",
                    "dimensions": "N/A",
                    "file_size_bytes": file_size
                }
            }

        # Step 2: Check header and format integrity
        is_valid_image = False
        image_format = "UNKNOWN"
        image_size = (0, 0)
        try:
            with Image.open(io.BytesIO(file_bytes)) as img:
                img.verify()
            with Image.open(io.BytesIO(file_bytes)) as img:
                image_format = img.format or "UNKNOWN"
                image_size = img.size
                is_valid_image = True
        except (UnidentifiedImageError, OSError, Exception) as e:
            # Malformed image header or corrupted payload
            findings.append(f"Carrier failed image verification: {str(e)}")
            return {
                "classification": "MALFORMED_UNSUPPORTED",
                "method": method_desc,
                "disclaimer": disclaimer_text,
                "is_suspicious": True,
                "anomaly_detected": True,
                "confidence_level": "HIGH",
                "extracted_payload_preview": None,
                "extraction_status": "CORRUPTED_CARRIER",
                "trailing_data_detected": False,
                "trailing_bytes_count": 0,
                "lsb_anomaly_detected": False,
                "entropy": entropy,
                "findings": findings,
                "checks_performed": checks_performed,
                "methodology_disclosures": cls.METHODOLOGY_DISCLOSURES,
                "hashes": {"sha256": sha256_hash, "md5": md5_hash},
                "image_details": {"format": "CORRUPT", "dimensions": "N/A", "file_size_bytes": file_size}
            }

        # Step 3: LSB Decoding Analysis
        lsb_res = cls.decode_lsb_png(file_bytes)
        if lsb_res.get("detected"):
            findings.append(
                f"Recovered valid LSB payload ({lsb_res.get('payload_length')} bytes) using {lsb_res.get('framing')} framing."
            )
            if lsb_res.get("payload_preview"):
                findings.append(f"Decoded LSB secret text: '{lsb_res.get('payload_preview')[:80]}'")
            
            return {
                "classification": "LSB_PAYLOAD",
                "method": method_desc,
                "disclaimer": disclaimer_text,
                "is_suspicious": True,
                "anomaly_detected": True,
                "confidence_level": "HIGH",
                "extracted_payload_preview": lsb_res.get("payload_preview"),
                "extraction_status": "EXTRACTED_LSB_SECRET",
                "trailing_data_detected": False,
                "trailing_bytes_count": 0,
                "lsb_anomaly_detected": True,
                "entropy": entropy,
                "findings": findings,
                "checks_performed": checks_performed,
                "methodology_disclosures": cls.METHODOLOGY_DISCLOSURES,
                "hashes": {"sha256": sha256_hash, "md5": md5_hash},
                "image_details": {
                    "format": image_format,
                    "dimensions": f"{image_size[0]}x{image_size[1]}",
                    "file_size_bytes": file_size
                }
            }

        # Step 4: Shannon Entropy & Non-Payload Variance Check
        if entropy > 7.92:
            findings.append(
                f"Elevated Shannon entropy ({entropy:.4f} / 8.0) suggests compressed or encrypted content, but no structured LSB/EOF payload was recognized."
            )
            return {
                "classification": "MODIFIED_IRRELEVANT_BYTES",
                "method": method_desc,
                "disclaimer": disclaimer_text,
                "is_suspicious": True,
                "anomaly_detected": True,
                "confidence_level": "MEDIUM",
                "extracted_payload_preview": None,
                "extraction_status": "HIGH_ENTROPY_NO_PAYLOAD",
                "trailing_data_detected": False,
                "trailing_bytes_count": 0,
                "lsb_anomaly_detected": False,
                "entropy": entropy,
                "findings": findings,
                "checks_performed": checks_performed,
                "methodology_disclosures": cls.METHODOLOGY_DISCLOSURES,
                "hashes": {"sha256": sha256_hash, "md5": md5_hash},
                "image_details": {
                    "format": image_format,
                    "dimensions": f"{image_size[0]}x{image_size[1]}",
                    "file_size_bytes": file_size
                }
            }

        findings.append("No hidden payload or structural EOF anomaly detected. Carrier verified as clean.")
        return {
            "classification": "CLEAN",
            "method": method_desc,
            "disclaimer": disclaimer_text,
            "is_suspicious": False,
            "anomaly_detected": False,
            "confidence_level": "HIGH",
            "extracted_payload_preview": None,
            "extraction_status": "CLEAN_NO_ANOMALY",
            "trailing_data_detected": False,
            "trailing_bytes_count": 0,
            "lsb_anomaly_detected": False,
            "entropy": entropy,
            "findings": findings,
            "checks_performed": checks_performed,
            "methodology_disclosures": cls.METHODOLOGY_DISCLOSURES,
            "hashes": {"sha256": sha256_hash, "md5": md5_hash},
            "image_details": {
                "format": image_format,
                "dimensions": f"{image_size[0]}x{image_size[1]}",
                "file_size_bytes": file_size
            }
        }

    @classmethod
    def create_test_fixtures(cls) -> Dict[str, Dict[str, Any]]:
        """
        Generates in-memory ground-truth byte fixtures for all 5 test scenarios:
        1. CLEAN: Unmodified PNG image.
        2. APPENDED_PAYLOAD: Valid image with appended secret after EOF marker.
        3. LSB_PAYLOAD: Valid PNG with secret encoded into RGB LSB bits.
        4. MODIFIED_IRRELEVANT_BYTES: Valid PNG with subtle noise without LSB frame or EOF trailer.
        5. MALFORMED_UNSUPPORTED: Truncated/corrupted file bytes.
        """
        # Base Clean PNG
        base_img = Image.new("RGB", (64, 64), color=(68, 108, 179))
        clean_buf = io.BytesIO()
        base_img.save(clean_buf, format="PNG")
        clean_bytes = clean_buf.getvalue()

        # Appended EOF Payload
        eof_secret = b"\n--- SECRET INVESTIGATION INTEL: SUSPECT UPI quickrefunder99@okaxis ---\n"
        appended_bytes = clean_bytes + eof_secret

        # LSB Payload
        lsb_secret_text = "OPERATION SHADOWVAULT: SUSPECT UPI quickrefunder99@okaxis"
        lsb_bytes = cls.encode_lsb_png(clean_bytes, lsb_secret_text)

        # Modified Irrelevant Bytes (Metadata comment added or minor non-LSB bit change)
        noise_bytes = bytearray(clean_bytes)
        # Modify bytes in IDAT chunk without altering format or embedding LSB payload
        if len(noise_bytes) > 60:
            noise_bytes[50] = (noise_bytes[50] + 1) % 256
        # Or alternatively an image with high entropy noise
        noise_img = Image.new("RGB", (64, 64))
        import random
        rng = random.Random(42)
        noise_data = bytes(rng.getrandbits(8) for _ in range(64 * 64 * 3))
        noise_img = Image.frombytes("RGB", (64, 64), noise_data)
        noise_buf = io.BytesIO()
        noise_img.save(noise_buf, format="PNG")
        modified_bytes = noise_buf.getvalue()

        # Malformed
        malformed_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"\x00\x00" * 4 + b"\xff\xaa\xbb"

        return {
            "CLEAN": {
                "filename": "fixture_clean.png",
                "bytes": clean_bytes,
                "expected_classification": "CLEAN"
            },
            "APPENDED_PAYLOAD": {
                "filename": "fixture_appended_eof.png",
                "bytes": appended_bytes,
                "expected_classification": "APPENDED_PAYLOAD",
                "expected_preview_contains": "quickrefunder99@okaxis"
            },
            "LSB_PAYLOAD": {
                "filename": "fixture_lsb_encoded.png",
                "bytes": lsb_bytes,
                "expected_classification": "LSB_PAYLOAD",
                "expected_preview_contains": "OPERATION SHADOWVAULT"
            },
            "MODIFIED_IRRELEVANT_BYTES": {
                "filename": "fixture_high_entropy_noise.png",
                "bytes": modified_bytes,
                "expected_classification": "MODIFIED_IRRELEVANT_BYTES"
            },
            "MALFORMED_UNSUPPORTED": {
                "filename": "fixture_corrupted.png",
                "bytes": malformed_bytes,
                "expected_classification": "MALFORMED_UNSUPPORTED"
            }
        }

    @classmethod
    def generate_fixture_clean(cls) -> bytes:
        return cls.create_test_fixtures()["CLEAN"]["bytes"]

    @classmethod
    def generate_fixture_appended_eof(cls) -> bytes:
        return cls.create_test_fixtures()["APPENDED_PAYLOAD"]["bytes"]

    @classmethod
    def generate_fixture_lsb_encoded(cls) -> bytes:
        return cls.create_test_fixtures()["LSB_PAYLOAD"]["bytes"]

    @classmethod
    def generate_fixture_tsg1_encoded(cls) -> bytes:
        """Generates ground-truth TSG1 specification LSB carrier."""
        from backend.app.services.steganography_studio_service import SteganographyStudioService
        clean = cls.generate_fixture_clean()
        return SteganographyStudioService.encode_tsg1_lsb(
            clean,
            "THREATSHIELD TEST: hidden message successfully extracted."
        )

    @classmethod
    def generate_fixture_modified_bytes(cls) -> bytes:
        return cls.create_test_fixtures()["MODIFIED_IRRELEVANT_BYTES"]["bytes"]
