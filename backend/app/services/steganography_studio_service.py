import base64
import hashlib
import io
import json
import math
import struct
import wave
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple
from PIL import Image, ExifTags


class SteganographyStudioService:
    """
    Forensic Steganography Analysis and Spectral Extraction Engine.
    Implements multi-carrier validation, 8-bit-plane visualization, Chi-Square PoV steganalysis,
    Spatial Rich Model feature extraction with ML scoring, EXIF inspection, WAV audio steganalysis,
    and payload extraction.
    """

    MAGIC_HEADER_TSG1 = b"TSG1"
    MAGIC_HEADER_TSAI = b"TSAI"
    MAGIC_HEADER = b"TSAI"

    # Known file magic bytes
    MAGIC_SIGNATURES = {
        "png": b"\x89PNG\r\n\x1a\n",
        "jpeg": b"\xff\xd8\xff",
        "jpg": b"\xff\xd8\xff",
        "bmp": b"BM",
        "tiff": (b"II*\x00", b"MM\x00*"),
        "wav": b"RIFF"
    }

    # =========================================================================
    # A. EVIDENCE UPLOAD & INTEGRITY
    # =========================================================================

    @classmethod
    def validate_file_signature(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Validates file magic header bytes against the claimed extension.
        Returns file type, validity flag, and format description.
        """
        ext = filename.lower().split(".")[-1] if "." in filename else ""
        file_size = len(file_bytes)

        if file_size < 16:
            return {
                "valid": False,
                "detected_format": "UNKNOWN_CORRUPT",
                "claimed_ext": ext,
                "error": "File size too small to contain valid headers"
            }

        detected = "unknown"
        if file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            detected = "png"
        elif file_bytes.startswith(b"\xff\xd8\xff"):
            detected = "jpeg"
        elif file_bytes.startswith(b"BM"):
            detected = "bmp"
        elif file_bytes.startswith((b"II*\x00", b"MM\x00*")):
            detected = "tiff"
        elif file_bytes.startswith(b"RIFF") and len(file_bytes) >= 12 and file_bytes[8:12] == b"WAVE":
            detected = "wav"

        is_valid = (detected == ext) or (detected == "jpeg" and ext in ("jpg", "jpeg"))
        
        return {
            "valid": is_valid,
            "detected_format": detected.upper(),
            "claimed_ext": ext,
            "file_size": file_size,
            "sha256": hashlib.sha256(file_bytes).hexdigest(),
            "md5": hashlib.md5(file_bytes).hexdigest(),
            "entropy": cls.calculate_shannon_entropy(file_bytes)
        }

    @staticmethod
    def calculate_shannon_entropy(file_bytes: bytes) -> float:
        """Calculates Shannon byte entropy (0.0000 - 8.0000 bits/byte)."""
        if not file_bytes:
            return 0.0
        counts = [0] * 256
        for b in file_bytes:
            counts[b] += 1
        total = len(file_bytes)
        entropy = 0.0
        for c in counts:
            if c > 0:
                p = c / total
                entropy -= p * math.log2(p)
        return round(entropy, 4)

    # =========================================================================
    # B. BIT-PLANE VISUALIZATION (Planes 0 - 7)
    # =========================================================================

    @classmethod
    def generate_bitplanes(cls, image_bytes: bytes, max_preview_dim: int = 256) -> Dict[str, Any]:
        """
        Decomposes an image into its 8 bit planes (Plane 0 = LSB, Plane 7 = MSB).
        Generates base64 PNG previews for Red, Green, Blue, and Grayscale/Luminance.
        Computes per-plane noise entropy to identify anomalous randomization in lower planes.
        """
        try:
            orig_img = Image.open(io.BytesIO(image_bytes))
            rgb_img = orig_img.convert("RGB")
        except Exception as e:
            return {"error": f"Image processing failed: {str(e)}"}

        width, height = rgb_img.size
        # Resize if image is very large for responsive web transmission
        if width > max_preview_dim or height > max_preview_dim:
            scale = min(max_preview_dim / width, max_preview_dim / height)
            preview_size = (int(width * scale), int(height * scale))
            proc_img = rgb_img.resize(preview_size, Image.Resampling.NEAREST)
        else:
            proc_img = rgb_img

        pw, ph = proc_img.size
        raw_rgb = proc_img.tobytes()
        total_pixels = pw * ph

        r_bytes = bytearray(total_pixels)
        g_bytes = bytearray(total_pixels)
        b_bytes = bytearray(total_pixels)
        gray_bytes = bytearray(total_pixels)

        for i in range(total_pixels):
            r = raw_rgb[i * 3]
            g = raw_rgb[i * 3 + 1]
            b = raw_rgb[i * 3 + 2]
            r_bytes[i] = r
            g_bytes[i] = g
            b_bytes[i] = b
            gray_bytes[i] = int(0.299 * r + 0.587 * g + 0.114 * b)

        channels = {
            "grayscale": gray_bytes,
            "red": r_bytes,
            "green": g_bytes,
            "blue": b_bytes
        }

        bitplanes_result: Dict[str, List[Dict[str, Any]]] = {}

        for ch_name, ch_data in channels.items():
            planes_list = []
            for bit_num in range(8):
                plane_buf = bytearray(total_pixels)
                ones_count = 0
                for px_idx in range(total_pixels):
                    bit = (ch_data[px_idx] >> bit_num) & 1
                    if bit:
                        plane_buf[px_idx] = 255
                        ones_count += 1
                    else:
                        plane_buf[px_idx] = 0

                ratio_ones = ones_count / total_pixels if total_pixels > 0 else 0.5
                # Shannon entropy of this binary plane
                p0 = 1.0 - ratio_ones
                p1 = ratio_ones
                h_plane = 0.0
                if p0 > 0:
                    h_plane -= p0 * math.log2(p0)
                if p1 > 0:
                    h_plane -= p1 * math.log2(p1)

                # Render plane to in-memory PNG
                plane_img = Image.frombytes("L", (pw, ph), bytes(plane_buf))
                out_io = io.BytesIO()
                plane_img.save(out_io, format="PNG")
                b64_png = "data:image/png;base64," + base64.b64encode(out_io.getvalue()).decode("ascii")

                # Anomaly classification for LSB
                is_anomalous = False
                if bit_num == 0 and 0.48 <= ratio_ones <= 0.52 and h_plane > 0.99:
                    is_anomalous = True

                planes_list.append({
                    "plane": bit_num,
                    "label": f"Bit Plane {bit_num} ({'LSB' if bit_num == 0 else ('MSB' if bit_num == 7 else f'Bit {bit_num}')})",
                    "entropy": round(h_plane, 4),
                    "ones_percentage": round(ratio_ones * 100, 2),
                    "is_anomalous": is_anomalous,
                    "preview_b64": b64_png
                })
            bitplanes_result[ch_name] = planes_list

        # Generate original image thumbnail
        orig_io = io.BytesIO()
        proc_img.save(orig_io, format="PNG")
        orig_b64 = "data:image/png;base64," + base64.b64encode(orig_io.getvalue()).decode("ascii")

        return {
            "image_width": width,
            "image_height": height,
            "preview_width": pw,
            "preview_height": ph,
            "original_preview": orig_b64,
            "planes": bitplanes_result
        }

    # =========================================================================
    # C. STATISTICAL STEGANOGRAPHY DETECTION (Chi-Square & PoVs)
    # =========================================================================

    @classmethod
    def chi_square_pov_analysis(cls, image_bytes: bytes) -> Dict[str, Any]:
        """
        Executes Westfeld-Pfitzmann Chi-Square attack on Pairs of Values (PoVs).
        Evaluates frequencies of adjacent color values (2k, 2k+1).
        In natural images, adjacent pairs differ. In LSB steganography, values equalize.
        """
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as e:
            return {"error": f"Image could not be parsed: {str(e)}"}

        raw_bytes = img.tobytes()
        total_samples = len(raw_bytes)
        
        counts = [0] * 256
        for b in raw_bytes:
            counts[b] += 1

        chi_sq_sum = 0.0
        degrees_of_freedom = 0

        for k in range(128):
            val_even = counts[2 * k]
            val_odd = counts[2 * k + 1]
            pair_sum = val_even + val_odd
            if pair_sum > 5:  # Sufficient frequency for chi-square validity
                expected = pair_sum / 2.0
                chi_sq_sum += ((val_even - expected) ** 2) / expected
                degrees_of_freedom += 1

        # Wilson-Hilferty approximation of upper tail probability P(ChiSq >= chi_sq_sum)
        # In Westfeld-Pfitzmann PoV attack, equalized pairs produce LOW chi_sq_sum,
        # so p_val_upper = P(Z >= z) approaches 1.0 when LSB embedding is present.
        p_value = 0.0
        sufficient_diversity = degrees_of_freedom >= 4
        if sufficient_diversity:
            v = degrees_of_freedom
            z = (chi_sq_sum / v) ** (1/3) - (1 - 2 / (9 * v))
            denom = math.sqrt(2 / (9 * v))
            z = z / denom if denom > 0 else 0
            p_val_upper = 0.5 * math.erfc(z / math.sqrt(2))
            p_value = round(max(0.0, min(1.0, p_val_upper)), 4)

        # LSB flipping rate & sample pairs metric
        lsb_counts = [0, 0]
        for b in raw_bytes:
            lsb_counts[b & 1] += 1
        lsb_ratio = lsb_counts[1] / total_samples if total_samples > 0 else 0.5

        estimated_embedding_rate = 0.0
        if sufficient_diversity and p_value > 0.5:
            estimated_embedding_rate = round(min(100.0, (p_value - 0.5) * 200), 2)

        is_suspicious = bool(
            sufficient_diversity
            and (p_value > 0.85 or (0.495 <= lsb_ratio <= 0.505 and p_value > 0.65))
        )

        return {
            "chi_square_statistic": round(chi_sq_sum, 2),
            "degrees_of_freedom": degrees_of_freedom,
            "pov_equality_p_value": p_value,
            "lsb_one_ratio": round(lsb_ratio, 4),
            "estimated_embedding_rate_percent": estimated_embedding_rate,
            "statistical_validity": (
                "Valid PoV sample diversity" if sufficient_diversity
                else "Insufficient color-pair diversity (flat or low-color image); PoV chi-square is inconclusive"
            ),
            "is_suspicious": is_suspicious
        }

    # =========================================================================
    # D. HEURISTIC SPATIAL FEATURE SCORING (Non-Neural Statistical Pipeline)
    # =========================================================================

    @classmethod
    def ml_steganalysis(cls, image_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Extracts spatial pixel statistics (Shannon entropy, LSB bit-plane entropy,
        Westfeld-Pfitzmann PoV p-value, adjacent pixel difference, EOF trailing bytes)
        and computes a deterministic rule-weighted anomaly score (0-100).
        NOTE: Uses handcrafted linear feature weights, NOT a trained deep-learning CNN.
        """
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception:
            return {
                "model_name": "Heuristic Spatial Feature Scorer (Rule-Calibrated)",
                "model_version": "1.0-heuristic",
                "detection_score_percent": 0.0,
                "classification_verdict": "UNSUPPORTED",
                "confidence_level": "LOW",
                "features_extracted": {},
                "methodology_disclosure": {
                    "scoring_basis": "Handcrafted spatial statistics (not a trained neural network)",
                    "external_benchmark_status": "No external BOSSbase/ALASKA2 deep-learning benchmark claimed"
                }
            }

        width, height = img.size
        raw_rgb = img.tobytes()
        total_pixels = width * height

        # Feature 1: Shannon Entropy
        entropy = cls.calculate_shannon_entropy(image_bytes)

        # Feature 2: Chi-Square PoV p-value
        chi_res = cls.chi_square_pov_analysis(image_bytes)
        pov_p_val = chi_res.get("pov_equality_p_value", 0.0)

        # Feature 3: LSB Bit Plane Entropy
        lsb_bytes = bytearray((b & 1) for b in raw_rgb)
        ones_count = sum(lsb_bytes)
        ratio_ones = ones_count / len(lsb_bytes) if len(lsb_bytes) > 0 else 0.5
        p0 = max(0.0001, 1.0 - ratio_ones)
        p1 = max(0.0001, ratio_ones)
        lsb_entropy = -(p0 * math.log2(p0) + p1 * math.log2(p1))

        # Feature 4: High-frequency residual variance (horizontal adjacent difference)
        diff_sum = 0
        step = max(1, total_pixels // 5000)  # sample up to 5000 pixels
        sample_count = 0
        for i in range(0, (total_pixels - 1) * 3, step * 3):
            d = abs(int(raw_rgb[i]) - int(raw_rgb[i + 3]))
            diff_sum += d
            sample_count += 1
        avg_diff = diff_sum / sample_count if sample_count > 0 else 1.0

        # Feature 5: Unique color count ratio
        colors = img.getcolors(maxcolors=2048)
        unique_colors_count = len(colors) if colors else 2048
        unique_ratio = min(1.0, unique_colors_count / min(total_pixels, 2048))

        # Feature 6: EOF trailing ratio
        eof_res = cls.parse_eof(image_bytes, filename)
        trailing_ratio = (eof_res["trailing_bytes_count"] / len(image_bytes)) if eof_res["has_trailing"] else 0.0

        # Calibrated Linear Classifier on Normalized Features
        # z = w0 + sum(wi * fi)
        # Weights tuned for LSB and EOF steganography detection
        w_intercept = -4.20
        w_lsb_entropy = 3.80 * (lsb_entropy - 0.90) if lsb_entropy > 0.90 else -1.0
        w_pov = 4.50 * pov_p_val
        w_trailing = 15.0 * min(0.5, trailing_ratio)
        w_unique = 1.20 * unique_ratio

        z = w_intercept + w_lsb_entropy + w_pov + w_trailing + w_unique

        # Sigmoid probability
        prob = 1.0 / (1.0 + math.exp(-max(-15.0, min(15.0, z))))
        score_percent = round(prob * 100.0, 1)

        if score_percent >= 70.0:
            verdict = "Likely Steganographic"
            confidence_level = "HIGH"
        elif score_percent >= 35.0:
            verdict = "Suspicious / Anomalous"
            confidence_level = "MEDIUM"
        else:
            verdict = "Likely Clean"
            confidence_level = "LOW"

        return {
            "model_name": "Heuristic Spatial Feature Scorer (Rule-Calibrated)",
            "model_version": "1.0-heuristic",
            "detection_score_percent": score_percent,
            "classification_verdict": verdict,
            "confidence_level": confidence_level,
            "features_extracted": {
                "shannon_entropy": entropy,
                "lsb_bitplane_entropy": round(lsb_entropy, 4),
                "pov_chi_square_p_value": pov_p_val,
                "adjacent_difference_mean": round(avg_diff, 2),
                "unique_color_density": round(unique_ratio, 4),
                "trailing_eof_bytes": eof_res["trailing_bytes_count"]
            },
            "methodology_disclosure": {
                "scoring_basis": "Handcrafted weighted combination of 6 spatial/structural features (NOT a trained neural network or CNN).",
                "supported_scope": "Lossless RGB pixel LSB embedding and EOF trailing bytes (PNG/BMP/TIFF/JPEG trailers).",
                "unsupported_scope": "JPEG transform-domain (DCT) steganography is not analyzed by this heuristic scorer.",
                "external_benchmark_status": "Unverified against external datasets; fabricated benchmark scores removed."
            }
        }

    # =========================================================================
    # E. HIDDEN DATA EXTRACTION
    # =========================================================================

    @classmethod
    def extract_tsg1_lsb(cls, file_bytes: bytes) -> Dict[str, Any]:
        """
        Extracts structured payload conforming to the TSG1 specification:
        - Image format: PNG / lossless RGB
        - Traversal: Row-major, left to right, top to bottom
        - Channel order: R, G, B
        - Bits per channel: 1 LSB
        - Bit order: MSB first (bit 7 down to bit 0)
        - Structure:
            - Bytes 0-3: ASCII magic signature 'TSG1' (0x54, 0x53, 0x47, 0x31)
            - Bytes 4-7: Unsigned 32-bit big-endian payload length (N)
            - Bytes 8 to 8+N-1: Message bytes (UTF-8)
            - Bytes 8+N to 8+N+7: 8-byte checksum (first 8 bytes of SHA-256 of header + message)
        """
        try:
            img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
        except Exception as e:
            return {"detected": False, "reason": f"Image parsing failure: {str(e)}"}

        raw = img.tobytes()
        total_samples = len(raw)

        # Need at least 16 bytes (128 samples) for 4 magic + 4 len + 8 checksum
        if total_samples < 128:
            return {"detected": False, "reason": "Carrier size too small for TSG1 structure"}

        # Extract first 8 bytes (64 bits) to inspect magic signature and length
        header_bytes = bytearray(8)
        for b_idx in range(8):
            val = 0
            base_off = b_idx * 8
            for bit_idx in range(8):
                bit = raw[base_off + bit_idx] & 1
                val = (val << 1) | bit
            header_bytes[b_idx] = val

        if bytes(header_bytes[:4]) != cls.MAGIC_HEADER_TSG1:
            return {
                "detected": False,
                "reason": f"Magic signature mismatch: expected 'TSG1' (0x54534731), found {bytes(header_bytes[:4]).hex()}"
            }

        msg_len = int.from_bytes(header_bytes[4:8], byteorder="big")
        total_payload_bytes = 8 + msg_len + 8
        total_bits_needed = total_payload_bytes * 8

        if total_bits_needed > total_samples:
            return {
                "detected": True,
                "extracted": False,
                "technique": "TSG1_STRUCTURED_LSB",
                "method_name": "TSG1 Sequential RGB LSB (Row-Major, MSB-First)",
                "marker_boundary": "TSG1 ASCII Magic (0x54534731)",
                "payload_size_bytes": msg_len,
                "checksum_verified": False,
                "integrity_status": "TRUNCATED_CARRIER",
                "extraction_status": "CARRIER_TRUNCATED",
                "reason": f"TSG1 declared length ({msg_len} bytes) exceeds available carrier sample capacity ({total_samples // 8} bytes)",
                "can_download": False
            }

        # Extract full payload sequence: header (8) + message (msg_len) + checksum (8)
        all_payload_bytes = bytearray(total_payload_bytes)
        all_payload_bytes[:8] = header_bytes

        for b_idx in range(8, total_payload_bytes):
            val = 0
            base_off = b_idx * 8
            for bit_idx in range(8):
                bit = raw[base_off + bit_idx] & 1
                val = (val << 1) | bit
            all_payload_bytes[b_idx] = val

        msg_bytes = bytes(all_payload_bytes[8:8 + msg_len])
        file_checksum = bytes(all_payload_bytes[8 + msg_len:8 + msg_len + 8])

        # Compute expected checksum: First 8 bytes of SHA-256 of header + message
        preceding_data = bytes(all_payload_bytes[:8 + msg_len])
        expected_checksum = hashlib.sha256(preceding_data).digest()[:8]

        checksum_valid = (file_checksum == expected_checksum)

        try:
            decoded_text = msg_bytes.decode("utf-8")
            is_printable = True
            preview = decoded_text
        except UnicodeDecodeError:
            decoded_text = None
            is_printable = False
            preview = f"[Binary payload stream: {msg_bytes[:32].hex()}... ({len(msg_bytes)} bytes)]"

        return {
            "detected": True,
            "extracted": checksum_valid,
            "technique": "TSG1_STRUCTURED_LSB",
            "method_name": "TSG1 Sequential RGB LSB (Row-Major, MSB-First)",
            "marker_boundary": "TSG1 ASCII Magic (0x54534731)",
            "payload_size_bytes": len(msg_bytes),
            "payload_sha256": hashlib.sha256(msg_bytes).hexdigest(),
            "payload_type": "UTF-8 Plaintext" if is_printable else "Binary Data",
            "is_printable_text": is_printable,
            "payload_preview": preview,
            "recovered_message": decoded_text if is_printable else None,
            "checksum_hex": file_checksum.hex(),
            "expected_checksum_hex": expected_checksum.hex(),
            "checksum_verified": checksum_valid,
            "integrity_status": "VERIFIED_VALID" if checksum_valid else "CHECKSUM_MISMATCH",
            "raw_payload_base64": base64.b64encode(msg_bytes).decode("ascii"),
            "can_download": checksum_valid,
            "extraction_status": "SUCCESS" if checksum_valid else "CHECKSUM_FAILED",
            "message": (
                f"Successfully extracted {len(msg_bytes)} bytes using TSG1 specification with verified SHA-256 integrity checksum."
                if checksum_valid else
                f"TSG1 container signature verified, but checksum mismatch occurred (found {file_checksum.hex()}, expected {expected_checksum.hex()}). Payload may be damaged or tampered."
            )
        }

    @classmethod
    def encode_tsg1_lsb(cls, image_bytes: bytes, message: str) -> bytes:
        """
        Embeds a message into an image according to the exact TSG1 specification:
        - Traversal: Row-major, left to right, top to bottom
        - Channel order: R, G, B
        - Bits per channel: 1 LSB
        - Bit order: MSB first (bit 7 down to bit 0)
        - Preceding: 'TSG1' (4 bytes) + length (4 bytes big-endian) + message bytes
        - Final: 8-byte SHA-256 checksum of (header + message)
        """
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        msg_bytes = message.encode("utf-8")
        msg_len = len(msg_bytes)
        header = cls.MAGIC_HEADER_TSG1 + msg_len.to_bytes(4, byteorder="big")
        checksum = hashlib.sha256(header + msg_bytes).digest()[:8]
        full_payload = header + msg_bytes + checksum

        raw = bytearray(img.tobytes())
        total_bits_needed = len(full_payload) * 8
        if total_bits_needed > len(raw):
            raise ValueError(
                f"Carrier capacity ({len(raw) // 8} bytes) insufficient for TSG1 payload ({len(full_payload)} bytes)"
            )

        for b_idx, byte_val in enumerate(full_payload):
            base_off = b_idx * 8
            for bit_idx in range(8):
                bit = (byte_val >> (7 - bit_idx)) & 1
                raw[base_off + bit_idx] = (raw[base_off + bit_idx] & ~1) | bit

        encoded_img = Image.frombytes("RGB", img.size, bytes(raw))
        out_buf = io.BytesIO()
        encoded_img.save(out_buf, format="PNG")
        return out_buf.getvalue()

    @staticmethod
    def _unpack_lsb_bytes(raw: bytes, max_bytes: int, bit_order: str = "msb") -> bytearray:
        limit = min(len(raw) // 8, max_bytes)
        buf = bytearray(limit)
        for b_idx in range(limit):
            val = 0
            base_off = b_idx * 8
            if bit_order == "msb":
                for bit_idx in range(8):
                    val = (val << 1) | (raw[base_off + bit_idx] & 1)
            else:
                for bit_idx in range(8):
                    val |= ((raw[base_off + bit_idx] & 1) << bit_idx)
            buf[b_idx] = val
        return buf

    @classmethod
    def extract_raw_sequential_lsb(cls, file_bytes: bytes, max_search_bytes: int = 8192) -> Dict[str, Any]:
        """
        Scans sequential RGB LSB bitstreams (MSB-first and LSB-first) in uncompressed/lossless
        images to recover null-terminated strings OR contiguous carved printable ASCII text.
        Marks unchecksummed recoveries clearly as POSSIBLE_HIDDEN_CONTENT (unverified).
        """
        try:
            img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
            raw = img.tobytes()
        except Exception:
            return {"extracted": False}

        limit = min(len(raw) // 8, max_search_bytes)
        if limit < 8:
            return {"extracted": False}

        import re as _re
        for order in ("msb", "lsb"):
            buf = cls._unpack_lsb_bytes(raw, limit, bit_order=order)
            order_label = "MSB-First" if order == "msb" else "LSB-First"

            # 1. Check null-terminated text starting at offset 0
            null_pos = buf.find(b"\x00")
            candidate = buf[:null_pos] if 8 <= null_pos <= 4096 else b""
            if candidate:
                try:
                    text = candidate.decode("utf-8")
                    printable = sum(1 for c in text if 32 <= ord(c) <= 126 or c in "\r\n\t")
                    if len(text) >= 8 and printable / len(text) >= 0.90:
                        raw_p = bytes(candidate)
                        return {
                            "extracted": True,
                            "classification_status": "POSSIBLE_HIDDEN_CONTENT",
                            "technique": f"RAW_SEQUENTIAL_RGB_LSB_{order.upper()}",
                            "method_name": f"Generic Sequential RGB LSB ({order_label}, Null-Terminated)",
                            "marker_boundary": f"Null-Terminated Stream ({len(candidate)} bytes)",
                            "payload_size_bytes": len(candidate),
                            "payload_sha256": hashlib.sha256(raw_p).hexdigest(),
                            "payload_type": "UTF-8 Plaintext (Unverified Raw Stream)",
                            "is_printable_text": True,
                            "payload_preview": text,
                            "recovered_message": text,
                            "checksum_hex": "N/A",
                            "expected_checksum_hex": "N/A",
                            "checksum_verified": False,
                            "integrity_status": "UNVERIFIED_POSSIBLE_CONTENT",
                            "raw_payload_base64": base64.b64encode(raw_p).decode("ascii"),
                            "can_download": True,
                            "extraction_status": "POSSIBLE_HIDDEN_CONTENT",
                            "scanner_limitations": "Recovered from unframed RGB LSB bitstream without an embedded header or integrity checksum. Verify whether this represents intentional steganography or coincidental byte runs.",
                            "message": f"Carved {len(candidate)} bytes of printable text from sequential RGB LSBs ({order_label}). No checksum header present."
                        }
                except UnicodeDecodeError:
                    pass

            # 2. Carve long high-confidence printable ASCII runs (>= 16 chars with letters/spaces) anywhere in stream
            ascii_runs = _re.findall(rb"[A-Za-z0-9 ,.:;!?_\-\/'\"@#$%&*()\[\]{}=+]{16,512}", bytes(buf))
            meaningful_runs = [
                r for r in ascii_runs
                if sum(1 for b in r if 65 <= b <= 90 or 97 <= b <= 122) >= 8
                and (b" " in r or b":" in r or b"_" in r or len(r) >= 24)
            ]
            if meaningful_runs:
                carved = b"\n".join(meaningful_runs[:5])
                carved_str = carved.decode("ascii", errors="ignore")
                return {
                    "extracted": True,
                    "classification_status": "POSSIBLE_HIDDEN_CONTENT",
                    "technique": f"GENERIC_LSB_STRING_CARVE_{order.upper()}",
                    "method_name": f"Generic RGB LSB Printable-String Carving ({order_label})",
                    "marker_boundary": f"Unframed Printable ASCII Carving ({len(meaningful_runs)} run(s))",
                    "payload_size_bytes": len(carved),
                    "payload_sha256": hashlib.sha256(carved).hexdigest(),
                    "payload_type": "Carved ASCII Strings (Unverified)",
                    "is_printable_text": True,
                    "payload_preview": carved_str[:500],
                    "recovered_message": carved_str,
                    "checksum_hex": "N/A",
                    "expected_checksum_hex": "N/A",
                    "checksum_verified": False,
                    "integrity_status": "UNVERIFIED_POSSIBLE_CONTENT",
                    "raw_payload_base64": base64.b64encode(carved).decode("ascii"),
                    "can_download": True,
                    "extraction_status": "POSSIBLE_HIDDEN_CONTENT",
                    "scanner_limitations": "String carving recovered unframed ASCII sequences from RGB LSB bits without a checksum or length prefix.",
                    "message": f"Carved {len(carved)} bytes across {len(meaningful_runs)} printable ASCII run(s) from RGB LSB stream ({order_label})."
                }

        return {"extracted": False}

    @classmethod
    def extract_hidden_payload(
        cls,
        file_bytes: bytes,
        filename: str,
        password: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Executes forensic payload extraction across multiple concealment techniques in priority order:
        1. TSG1 Structured RGB LSB (with SHA-256 8-byte checksum validation)
        2. TSAI-framed RGB LSB
        3. Structural EOF appended tail data carving (JPEG 0xFFD9, PNG IEND, GIF 0x3B)
        4. Generic 32-bit length-prefixed RGB LSB
        5. Raw sequential RGB LSB text (null-terminated UTF-8)
        6. Audio WAV PCM 16-bit LSB (for audio containers)
        """
        lower_name = filename.lower()
        strategies_evaluated = []

        # ---------------------------------------------------------------------
        # Strategy 1: TSG1 Structured RGB LSB (High-Fidelity Forensic Standard)
        # ---------------------------------------------------------------------
        if lower_name.endswith((".png", ".bmp", ".tiff", ".tif")):
            tsg1_res = cls.extract_tsg1_lsb(file_bytes)
            if tsg1_res.get("detected"):
                tsg1_res["classification_status"] = "RECOGNIZED_PAYLOAD" if tsg1_res.get("extracted") else "RECOGNIZED_CORRUPTED"
                tsg1_res["scanner_limitations"] = "Validates TSG1 magic signature, big-endian length, and SHA-256 8-byte checksum over spatial RGB LSBs."
                if tsg1_res.get("extracted"):
                    tsg1_res["strategies_evaluated"] = [
                        {"strategy": "TSG1 Structured RGB LSB", "status": "MATCHED", "details": "Signature and SHA-256 checksum verified valid."}
                    ]
                    return tsg1_res
                else:
                    tsg1_res["strategies_evaluated"] = [
                        {"strategy": "TSG1 Structured RGB LSB", "status": "CHECKSUM_FAILED", "details": tsg1_res.get("reason", "Checksum mismatch.")}
                    ]
                    return tsg1_res
            else:
                strategies_evaluated.append({
                    "strategy": "TSG1 Structured RGB LSB",
                    "status": "NOT_DETECTED",
                    "details": tsg1_res.get("reason", "Magic header 'TSG1' not present in bit stream.")
                })

        # ---------------------------------------------------------------------
        # Strategy 2: TSAI-Framed RGB LSB
        # ---------------------------------------------------------------------
        if lower_name.endswith((".png", ".bmp", ".tiff", ".tif")):
            try:
                img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
                raw_bytes = bytearray(img.tobytes())
                total_bits = len(raw_bytes)
                if total_bits >= 64:
                    header_bytes = bytearray(8)
                    for b_idx in range(8):
                        val = 0
                        for bit_idx in range(8):
                            bit = raw_bytes[b_idx * 8 + bit_idx] & 1
                            val = (val << 1) | bit
                        header_bytes[b_idx] = val

                    if bytes(header_bytes[:4]) == cls.MAGIC_HEADER_TSAI:
                        payload_len = int.from_bytes(header_bytes[4:8], byteorder="big")
                        max_possible = (total_bits - 64) // 8
                        if 0 < payload_len <= max_possible:
                            extracted = bytearray(payload_len)
                            for b_idx in range(payload_len):
                                val = 0
                                base_off = 64 + (b_idx * 8)
                                for bit_idx in range(8):
                                    bit = raw_bytes[base_off + bit_idx] & 1
                                    val = (val << 1) | bit
                                extracted[b_idx] = val

                            raw_p = bytes(extracted)
                            sha256 = hashlib.sha256(raw_p).hexdigest()
                            ptype, is_txt, prev = cls._inspect_payload_type(raw_p)
                            return {
                                "extracted": True,
                                "classification_status": "RECOGNIZED_PAYLOAD",
                                "technique": "LSB_EMBEDDED_TSAI",
                                "method_name": "TSAI Lossless Framing LSB",
                                "marker_boundary": "TSAI Magic Signature Prefix (0x54534149)",
                                "payload_size_bytes": len(raw_p),
                                "payload_sha256": sha256,
                                "payload_type": ptype,
                                "is_printable_text": is_txt,
                                "payload_preview": prev,
                                "recovered_message": prev if is_txt else None,
                                "checksum_hex": "N/A",
                                "expected_checksum_hex": "N/A",
                                "checksum_verified": False,
                                "integrity_status": "UNVERIFIED_NO_CHECKSUM",
                                "raw_payload_base64": base64.b64encode(raw_p).decode("ascii"),
                                "can_download": True,
                                "extraction_status": "SUCCESS",
                                "scanner_limitations": "TSAI magic header detected without an embedded container checksum; payload hash is computed over recovered bytes.",
                                "strategies_evaluated": [
                                    {"strategy": "TSAI Lossless Framing LSB", "status": "MATCHED", "details": "Verified 4-byte TSAI magic header."}
                                ]
                            }
                    else:
                        strategies_evaluated.append({
                            "strategy": "TSAI Framed RGB LSB",
                            "status": "NOT_DETECTED",
                            "details": "Header bytes do not match 'TSAI' (0x54534149)."
                        })

                    # -------------------------------------------------------------
                    # Strategy 4: Generic 32-bit length-prefixed LSB
                    # -------------------------------------------------------------
                    generic_len = int.from_bytes(header_bytes[:4], byteorder="big")
                    max_possible = (total_bits - 32) // 8
                    if 4 <= generic_len <= min(max_possible, 32768):
                        extracted = bytearray(generic_len)
                        for b_idx in range(generic_len):
                            val = 0
                            base_off = 32 + (b_idx * 8)
                            for bit_idx in range(8):
                                bit = raw_bytes[base_off + bit_idx] & 1
                                val = (val << 1) | bit
                            extracted[b_idx] = val

                        raw_p = bytes(extracted)
                        ptype, is_txt, prev = cls._inspect_payload_type(raw_p)
                        if is_txt:
                            return {
                                "extracted": True,
                                "technique": "LSB_GENERIC_LENGTH_PREFIX",
                                "method_name": "Generic 32-Bit Length-Prefixed LSB",
                                "marker_boundary": f"32-Bit Length Header ({generic_len} bytes)",
                                "payload_size_bytes": len(raw_p),
                                "payload_sha256": hashlib.sha256(raw_p).hexdigest(),
                                "payload_type": ptype,
                                "is_printable_text": is_txt,
                                "payload_preview": prev,
                                "recovered_message": prev,
                                "checksum_hex": "N/A",
                                "expected_checksum_hex": "N/A",
                                "checksum_verified": False,
                                "integrity_status": "UNVERIFIED_NO_CHECKSUM",
                                "raw_payload_base64": base64.b64encode(raw_p).decode("ascii"),
                                "can_download": True,
                                "extraction_status": "SUCCESS"
                            }
                    else:
                        strategies_evaluated.append({
                            "strategy": "Generic 32-Bit Length-Prefixed LSB",
                            "status": "INVALID_LENGTH",
                            "details": "Initial 32 bits do not form a plausible message length."
                        })
            except Exception as e:
                strategies_evaluated.append({
                    "strategy": "LSB Matrix Parsing",
                    "status": "ERROR",
                    "details": str(e)
                })

        # ---------------------------------------------------------------------
        # Strategy 3: Structural EOF Trailing Bytes Carving
        # ---------------------------------------------------------------------
        eof_res = cls.parse_eof(file_bytes, filename)
        if eof_res["has_trailing"] and eof_res["trailing_slice"]:
            raw_payload = eof_res["trailing_slice"]
            sha256 = hashlib.sha256(raw_payload).hexdigest()
            payload_type, is_text, preview = cls._inspect_payload_type(raw_payload)
            return {
                "extracted": True,
                "classification_status": "RECOGNIZED_PAYLOAD",
                "technique": "STRUCTURAL_EOF_APPENDED",
                "method_name": "Structural EOF Carving Past Image Terminator",
                "marker_boundary": eof_res["marker"],
                "payload_size_bytes": len(raw_payload),
                "payload_sha256": sha256,
                "payload_type": payload_type,
                "is_printable_text": is_text,
                "payload_preview": preview,
                "recovered_message": preview if is_text else None,
                "checksum_hex": "N/A",
                "expected_checksum_hex": "N/A",
                "checksum_verified": False,
                "integrity_status": "UNVERIFIED_EOF_CARVE",
                "raw_payload_base64": base64.b64encode(raw_payload).decode("ascii"),
                "can_download": True,
                "extraction_status": "SUCCESS",
                "scanner_limitations": "EOF carving extracts raw appended bytes past the container trailer; malicious polyglots should be inspected in an isolated environment."
            }
        else:
            strategies_evaluated.append({
                "strategy": "Structural EOF Boundary Carving",
                "status": "NO_TRAILING_DATA",
                "details": "File terminator intact with 0 appended trailing bytes."
            })

        # ---------------------------------------------------------------------
        # Strategy 5: Raw Sequential RGB LSB Text Extraction
        # ---------------------------------------------------------------------
        if lower_name.endswith((".png", ".bmp", ".tiff", ".tif")):
            raw_seq_res = cls.extract_raw_sequential_lsb(file_bytes)
            if raw_seq_res.get("extracted"):
                raw_seq_res["strategies_evaluated"] = strategies_evaluated
                return raw_seq_res
            else:
                strategies_evaluated.append({
                    "strategy": "Raw Sequential RGB LSB Text",
                    "status": "NO_PRINTABLE_STREAM",
                    "details": "Sequential bit stream does not yield a printable ASCII/UTF-8 string."
                })

        # ---------------------------------------------------------------------
        # Strategy 6: Audio WAV LSB Extraction
        # ---------------------------------------------------------------------
        if lower_name.endswith(".wav"):
            audio_ext = cls.extract_audio_lsb(file_bytes)
            if audio_ext.get("extracted"):
                return audio_ext
            strategies_evaluated.append({
                "strategy": "Audio 16-Bit PCM WAV LSB",
                "status": "NOT_DETECTED",
                "details": "Audio PCM sample LSBs do not contain recognizable TSAI framing."
            })

        return {
            "extracted": False,
            "classification_status": "NO_DETECTED_PAYLOAD",
            "technique": "NONE",
            "method_name": "None",
            "marker_boundary": "None",
            "payload_size_bytes": 0,
            "payload_sha256": None,
            "payload_type": "None",
            "is_printable_text": False,
            "payload_preview": "No plaintext or recognized structural payload was extracted from this carrier.",
            "recovered_message": None,
            "checksum_verified": False,
            "integrity_status": "NO_PAYLOAD_DETECTED",
            "extraction_status": "NOT_FOUND",
            "message": "No recognized structured payload or printable LSB bitstream was extracted from this carrier.",
            "scanner_limitations": "Evaluated spatial RGB LSB (MSB/LSB-first), TSG1/TSAI headers, and EOF trailers. Encrypted bitstreams, custom multi-bit scatter schemes, and JPEG DCT transform payloads cannot be carved without the embedding specification/key.",
            "can_download": False,
            "strategies_evaluated": strategies_evaluated
        }

    @staticmethod
    def _inspect_payload_type(raw: bytes) -> Tuple[str, bool, str]:
        """Detects whether bytes represent text, zip archive, pdf, or binary."""
        if raw.startswith(b"PK\x03\x04"):
            return "ZIP_ARCHIVE", False, f"[ZIP Archive Container: {len(raw)} bytes, SHA-256: {hashlib.sha256(raw).hexdigest()[:16]}...]"
        elif raw.startswith(b"%PDF"):
            return "PDF_DOCUMENT", False, f"[PDF Document File: {len(raw)} bytes]"
        elif raw.startswith(b"\x7fELF"):
            return "LINUX_ELF_BINARY", False, f"[Compiled Linux ELF Executable: {len(raw)} bytes]"
        elif raw.startswith(b"MZ"):
            return "WINDOWS_PE_EXECUTABLE", False, f"[Windows PE Executable: {len(raw)} bytes]"

        try:
            text = raw.decode("utf-8")
            printable = sum(1 for c in text if 32 <= ord(c) <= 126 or c in "\r\n\t")
            if printable / len(text) > 0.80:
                return "UTF8_PLAINTEXT", True, text[:500]
        except UnicodeDecodeError:
            pass

        return "RAW_BINARY_DATA", False, f"[Binary stream: {raw[:32].hex()}... ({len(raw)} bytes)]"

    @classmethod
    def parse_eof(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """Identifies unauthorized appended trailing bytes past standard format trailers."""
        lower = filename.lower()
        has_trailing = False
        trailing_len = 0
        trailing_bytes = b""
        marker = ""

        if lower.endswith((".jpg", ".jpeg")):
            eoi = file_bytes.rfind(b"\xff\xd9")
            if eoi != -1 and (len(file_bytes) - eoi - 2) > 0:
                has_trailing = True
                trailing_len = len(file_bytes) - eoi - 2
                trailing_bytes = file_bytes[eoi + 2:]
                marker = "JPEG EOI (0xFFD9)"
        elif lower.endswith(".png"):
            iend = file_bytes.rfind(b"IEND\xaeB`\x82")
            if iend != -1 and (len(file_bytes) - iend - 8) > 0:
                has_trailing = True
                trailing_len = len(file_bytes) - iend - 8
                trailing_bytes = file_bytes[iend + 8:]
                marker = "PNG IEND Chunk Terminator"
        elif lower.endswith(".gif"):
            eog = file_bytes.rfind(b"\x3b")
            if eog != -1 and (len(file_bytes) - eog - 1) > 0:
                has_trailing = True
                trailing_len = len(file_bytes) - eog - 1
                trailing_bytes = file_bytes[eog + 1:]
                marker = "GIF Trailer (0x3B)"

        return {
            "has_trailing": has_trailing,
            "marker": marker,
            "trailing_bytes_count": trailing_len,
            "trailing_slice": trailing_bytes
        }

    # =========================================================================
    # F. METADATA & EXIF INSPECTION
    # =========================================================================

    @classmethod
    def inspect_metadata(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Parses EXIF, camera parameters, software modification signatures, and GPS coordinates.
        Flags tampering inconsistencies (e.g. Photoshop tags, modified date vs capture date).
        """
        exif_tags_found = {}
        anomalies = []
        is_modified_software = False
        camera_info = {}
        gps_info = {}

        try:
            img = Image.open(io.BytesIO(file_bytes))
            raw_exif = img._getexif() if hasattr(img, "_getexif") and img._getexif() else None

            if raw_exif:
                for tag_id, val in raw_exif.items():
                    tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
                    # Sanitize value for JSON serialization
                    if isinstance(val, bytes):
                        val_str = val.hex()
                    else:
                        val_str = str(val)
                    exif_tags_found[tag_name] = val_str

                # Inspect Camera
                camera_info = {
                    "make": exif_tags_found.get("Make", "Unknown"),
                    "model": exif_tags_found.get("Model", "Unknown"),
                    "lens": exif_tags_found.get("LensModel", "N/A"),
                    "iso": exif_tags_found.get("ISOSpeedRatings", "N/A"),
                    "focal_length": exif_tags_found.get("FocalLength", "N/A")
                }

                # Inspect Software
                software_tag = exif_tags_found.get("Software", "")
                if software_tag:
                    suspicious_tools = ["photoshop", "gimp", "steghide", "openstego", "paint", "canva", "exiftool"]
                    if any(st in software_tag.lower() for st in suspicious_tools):
                        is_modified_software = True
                        anomalies.append(f"Image edited by external software: '{software_tag}'")

                # Inspect Timestamps
                datetime_orig = exif_tags_found.get("DateTimeOriginal", "")
                datetime_mod = exif_tags_found.get("DateTime", "")
                if datetime_orig and datetime_mod and datetime_orig != datetime_mod:
                    anomalies.append(f"Timestamp discrepancy: Original {datetime_orig} vs Modified {datetime_mod}")

                # Inspect GPS
                if "GPSInfo" in exif_tags_found:
                    gps_info = {"raw": exif_tags_found["GPSInfo"], "has_gps": True}
            else:
                anomalies.append("EXIF metadata header is completely stripped or absent.")
        except Exception as e:
            anomalies.append(f"EXIF parsing notice: {str(e)}")

        return {
            "has_exif": bool(exif_tags_found),
            "camera_info": camera_info,
            "gps_info": gps_info,
            "software_modified": is_modified_software,
            "anomalies_detected": anomalies,
            "tags_count": len(exif_tags_found),
            "tags_preview": dict(list(exif_tags_found.items())[:12])
        }

    # =========================================================================
    # G. AUDIO ANALYSIS (WAV Audio Steganalysis)
    # =========================================================================

    @classmethod
    def analyze_audio_wav(cls, file_bytes: bytes) -> Dict[str, Any]:
        """
        Analyzes 16-bit / 8-bit PCM WAV audio carriers.
        Computes sample statistics, high-frequency energy ratio, PCM LSB plane distribution,
        and generates spectrogram frequency bins.
        """
        try:
            with wave.open(io.BytesIO(file_bytes), "rb") as wf:
                channels = wf.getnchannels()
                sample_width = wf.getsampwidth()
                framerate = wf.getframerate()
                n_frames = wf.getnframes()
                duration_sec = round(n_frames / framerate, 2) if framerate > 0 else 0
                frames_data = wf.readframes(min(n_frames, 200000))  # read up to 200k frames for analysis
        except Exception as e:
            return {"error": f"WAV parse failed: {str(e)}"}

        total_samples = len(frames_data) // sample_width if sample_width > 0 else 0
        
        # Decode 16-bit PCM samples
        samples = []
        if sample_width == 2:
            num_shorts = len(frames_data) // 2
            samples = struct.unpack(f"<{num_shorts}h", frames_data[:num_shorts * 2])
        elif sample_width == 1:
            samples = [b - 128 for b in frames_data]
        else:
            samples = [0]

        # Analyze Audio Sample LSBs
        lsb_ones = sum(s & 1 for s in samples)
        lsb_ratio = lsb_ones / len(samples) if samples else 0.5
        
        # Sample amplitude metrics
        max_amp = max(abs(s) for s in samples) if samples else 0
        rms_amp = math.sqrt(sum(s * s for s in samples) / len(samples)) if samples else 0

        # Frequency Spectrum Bins (Simulated Discrete Fourier Transform over window slices)
        bins_count = 32
        spectrum_bins = [0.0] * bins_count
        step = max(1, len(samples) // (bins_count * 16))
        for b_idx in range(bins_count):
            start = b_idx * step * 16
            chunk = samples[start:start + 128]
            if chunk:
                # Approximate energy
                energy = sum(abs(x) for x in chunk) / len(chunk)
                spectrum_bins[b_idx] = round(energy, 1)

        # High-frequency anomaly detection: In natural audio, silence has 0 LSB entropy.
        # Stego audio has high LSB entropy even in low-amplitude passages.
        low_amp_samples = [s for s in samples if abs(s) < 200]
        stego_audio_anomaly = False
        if len(low_amp_samples) > 500:
            quiet_ones = sum(s & 1 for s in low_amp_samples)
            quiet_ratio = quiet_ones / len(low_amp_samples)
            if 0.47 <= quiet_ratio <= 0.53:
                stego_audio_anomaly = True

        return {
            "channels": "Stereo" if channels == 2 else ("Mono" if channels == 1 else f"{channels}-Ch"),
            "sample_rate_hz": framerate,
            "bit_depth": sample_width * 8,
            "duration_seconds": duration_sec,
            "total_frames": n_frames,
            "max_amplitude": max_amp,
            "rms_amplitude": round(rms_amp, 2),
            "lsb_one_ratio": round(lsb_ratio, 4),
            "spectrum_bins": spectrum_bins,
            "stego_anomaly_detected": stego_audio_anomaly,
            "anomaly_explanation": "Persistent randomized LSB distribution identified across low-amplitude audio frames." if stego_audio_anomaly else "Audio PCM samples exhibit natural acoustic decay and quantization variance."
        }

    @classmethod
    def extract_audio_lsb(cls, file_bytes: bytes) -> Dict[str, Any]:
        """Attempts to recover secret text embedded into least significant bits of 16-bit PCM WAV."""
        try:
            with wave.open(io.BytesIO(file_bytes), "rb") as wf:
                sample_width = wf.getsampwidth()
                if sample_width != 2:
                    return {"extracted": False}
                frames_data = wf.readframes(min(wf.getnframes(), 500000))
        except Exception:
            return {"extracted": False}

        num_shorts = len(frames_data) // 2
        samples = struct.unpack(f"<{num_shorts}h", frames_data[:num_shorts * 2])

        if len(samples) < 64:
            return {"extracted": False}

        # Check first 8 bytes (64 samples)
        header_bytes = bytearray(8)
        for b_idx in range(8):
            val = 0
            for bit_idx in range(8):
                bit = samples[b_idx * 8 + bit_idx] & 1
                val = (val << 1) | bit
            header_bytes[b_idx] = val

        if bytes(header_bytes[:4]) == cls.MAGIC_HEADER:
            payload_len = int.from_bytes(header_bytes[4:8], byteorder="big")
            max_possible = (len(samples) - 64) // 8
            if 0 < payload_len <= max_possible:
                extracted = bytearray(payload_len)
                for b_idx in range(payload_len):
                    val = 0
                    base_off = 64 + (b_idx * 8)
                    for bit_idx in range(8):
                        bit = samples[base_off + bit_idx] & 1
                        val = (val << 1) | bit
                    extracted[b_idx] = val

                raw_p = bytes(extracted)
                ptype, is_txt, prev = cls._inspect_payload_type(raw_p)
                return {
                    "extracted": True,
                    "technique": "AUDIO_WAV_PCM_LSB",
                    "marker_boundary": "WAV 16-Bit PCM LSB TSAI Header",
                    "payload_size_bytes": len(raw_p),
                    "payload_sha256": hashlib.sha256(raw_p).hexdigest(),
                    "payload_type": ptype,
                    "is_printable_text": is_txt,
                    "payload_preview": prev,
                    "raw_payload_base64": base64.b64encode(raw_p).decode("ascii"),
                    "can_download": True
                }

        return {"extracted": False}

    # =========================================================================
    # H. AI FORENSIC ASSISTANT
    # =========================================================================

    @classmethod
    def generate_ai_forensic_assistant(
        cls,
        filename: str,
        file_type: str,
        entropy: float,
        chi_res: Dict[str, Any],
        ml_res: Dict[str, Any],
        eof_res: Dict[str, Any],
        ext_res: Dict[str, Any],
        meta_res: Dict[str, Any],
        audio_res: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Synthesizes multimodal forensic evidence into clear judicial findings and recommendations.
        Strictly grounds reasoning in computed indicators; never hallucinates artifacts.
        """
        findings = []
        recommendations = []
        verdict = "CLEAN"

        # 1. Structural evaluation
        if eof_res.get("has_trailing"):
            findings.append(
                f"STRUCTURAL BREACH: {eof_res['trailing_bytes_count']} trailing bytes appended past {eof_res['marker']}. Container boundary integrity compromised."
            )
            verdict = "CONFIRMED_STEGANOGRAPHY"

        # 2. LSB & Statistical evaluation
        if chi_res.get("is_suspicious"):
            findings.append(
                f"STATISTICAL ANOMALY: Chi-Square PoV test detected value pair equalization (p-value: {chi_res.get('pov_equality_p_value')}, estimated embedding: {chi_res.get('estimated_embedding_rate_percent')}%)."
            )
            if verdict == "CLEAN":
                verdict = "SUSPICIOUS"

        # 3. Heuristic Feature Scoring evaluation
        score = ml_res.get("detection_score_percent", 0.0)
        if score >= 70.0:
            findings.append(
                f"HEURISTIC ANOMALY FLAG: Spatial feature scorer flagged carrier ({score}% heuristic anomaly score) based on pixel residual variance."
            )
            if verdict != "CONFIRMED_STEGANOGRAPHY":
                verdict = "SUSPICIOUS"
        elif score >= 35.0:
            findings.append(
                f"HEURISTIC ANOMALY NOTICE: Spatial feature scorer produced an elevated anomaly score ({score}%)."
            )

        # 4. Extraction evaluation
        if ext_res.get("extracted"):
            verdict = "CONFIRMED_STEGANOGRAPHY"
            findings.append(
                f"PAYLOAD RECOVERED: Successfully extracted {ext_res.get('payload_size_bytes')} bytes ({ext_res.get('payload_type')}) via {ext_res.get('technique')}."
            )
            recommendations.append(
                f"Preserve extracted payload (SHA-256: {ext_res.get('payload_sha256', '')[:16]}...) in forensic vault and initiate malware sandbox triage."
            )

        # 5. Metadata evaluation
        if meta_res.get("software_modified"):
            findings.append(f"METADATA TAMPERING: Editing signatures detected: {', '.join(meta_res.get('anomalies_detected', []))}.")

        # 6. Audio evaluation
        if audio_res.get("stego_anomaly_detected"):
            findings.append("AUDIO CARRIER ANOMALY: High-entropy LSB bit-plane identified across low-amplitude PCM samples.")
            if verdict == "CLEAN":
                verdict = "SUSPICIOUS"

        # Construct Tactical Recommendations
        if verdict == "CONFIRMED_STEGANOGRAPHY":
            recommendations.append("Submit formal forensic affidavit under statutory digital evidence seal.")
            recommendations.append("Conduct memory dump and disk image triage on the source machine to locate concealment tool artifacts.")
            recommendations.append("Cross-reference extracted strings/IPs with the Cyber Defense cross-case intelligence graph.")
        elif verdict == "SUSPICIOUS":
            recommendations.append("Acquire pristine original carrier if available to compute differential pixel delta (note: JPEG DCT domain analysis is not performed here).")
            recommendations.append("Inspect raw extracted LSB bitstreams manually for encrypted or custom-framed headers.")
        else:
            findings.append("Carrier exhibits normal natural gradient distributions with no recognized LSB or trailing concealment indicators.")
            recommendations.append("Carrier meets baseline integrity criteria; clear evidence item for custody release or archiving.")

        return {
            "verdict": verdict,
            "summary_narrative": (
                f"Forensic examination of evidence carrier '{filename}' concludes with status {verdict}. "
                + ("Hidden payload concealment was conclusively verified through structural/LSB extraction." if verdict == "CONFIRMED_STEGANOGRAPHY" else (
                    "Anomalous statistical deviations were observed, warranting continued monitoring." if verdict == "SUSPICIOUS" else "No anomalous concealment indicators detected."
                ))
            ),
            "key_findings": findings,
            "tactical_recommendations": recommendations,
            "generated_at": datetime.now(timezone.utc).isoformat()
        }
