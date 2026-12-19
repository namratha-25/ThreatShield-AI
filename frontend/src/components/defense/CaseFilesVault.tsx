import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  UploadCloud, 
  FileText, 
  FileCheck, 
  Download, 
  Eye, 
  ShieldCheck, 
  AlertTriangle, 
  Copy, 
  Check, 
  RefreshCw, 
  AlertCircle,
  File,
  Lock,
  HardDrive
} from 'lucide-react';
import { CaseFile } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { errorText } from '../../api/client';
import { useLabel, dateLocale, currentLang } from '../../i18n';

interface CaseFilesVaultProps {
  caseId: string;
  onFilesChanged?: () => void;
}

export const CaseFilesVault: React.FC<CaseFilesVaultProps> = ({ caseId, onFilesChanged }) => {
  const label = useLabel();
  const { t } = useTranslation();
  const [files, setFiles] = useState<CaseFile[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadCategory, setUploadCategory] = useState<string>('evidence_screenshot');
  const [uploadDescription, setUploadDescription] = useState<string>('');
  const [selectedUploadFiles, setSelectedUploadFiles] = useState<FileList | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // File Preview Modal
  const [previewFile, setPreviewFile] = useState<any | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Verification & Tamper states
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verificationResults, setVerificationResults] = useState<Record<string, any>>({});
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // USB / Pen Drive Physical Evidence State
  const [showUsbIntake, setShowUsbIntake] = useState<boolean>(false);
  const [usbDeviceId, setUsbDeviceId] = useState<string>('USB-PHYS-01');
  const [usbSerial, setUsbSerial] = useState<string>('SN-SANDISK-3881-A');
  const [usbVendor, setUsbVendor] = useState<string>('SanDisk');
  const [usbModel, setUsbModel] = useState<string>('Ultra Flair 32GB');
  const [usbFilesystem, setUsbFilesystem] = useState<string>('FAT32');
  const [usbVolumeLabel, setUsbVolumeLabel] = useState<string>('CONFIDENTIAL');
  const [usbWriteBlocked, setUsbWriteBlocked] = useState<boolean>(true);
  const [usbFile, setUsbFile] = useState<File | null>(null);
  const [isIngestingUsb, setIsIngestingUsb] = useState<boolean>(false);
  const [usbFeedback, setUsbFeedback] = useState<any | null>(null);
  const [usbError, setUsbError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const usbFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchCaseFiles();
  }, [caseId]);

  const handleUsbIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usbFile) {
      setUsbError(t('vault.pleaseSelectAForensicRawImage'));
      return;
    }

    setIsIngestingUsb(true);
    setUsbError(null);
    setUsbFeedback(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const formData = new FormData();
      formData.append('file', usbFile);
      formData.append('device_id', usbDeviceId);
      formData.append('serial_number', usbSerial);
      formData.append('vendor', usbVendor);
      formData.append('model', usbModel);
      formData.append('filesystem_type', usbFilesystem);
      formData.append('volume_label', usbVolumeLabel);
      formData.append('read_only_verified', String(usbWriteBlocked));

      const res = await fetch(`/api/cases/${caseId}/usb/ingest`, {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) },
        body: formData
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: t('vault.failedToIngestUsbForensicImage') }));
        throw new Error(errorText(err.detail, t('vault.usbIngestionFailed')));
      }

      const data = await res.json();
      setUsbFeedback(data);
      setUsbFile(null);
      if (usbFileInputRef.current) usbFileInputRef.current.value = '';
      await fetchCaseFiles();
      if (onFilesChanged) onFilesChanged();
    } catch (err: any) {
      setUsbError(err.message || t('vault.usbIngestionError'));
    } finally {
      setIsIngestingUsb(false);
    }
  };

  const fetchCaseFiles = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/files`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setFiles(data.files || []);
      }
    } catch (err) {
      console.error('Failed to load case files:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUploadFiles || selectedUploadFiles.length === 0) {
      setUploadError(t('vault.pleaseSelectAtLeastOneDocument'));
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const formData = new FormData();
      for (let i = 0; i < selectedUploadFiles.length; i++) {
        formData.append('files', selectedUploadFiles[i]);
      }
      formData.append('category', uploadCategory);
      formData.append('description', uploadDescription.trim());

      const res = await fetch(`/api/cases/${caseId}/files`, {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) },
        body: formData
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: t('vault.failedToUploadFiles') }));
        throw new Error(errorText(errData.detail, t('vault.uploadFailed')));
      }

      setUploadSuccess(t('vault.successfullyIngestedAndComputedSha256', { count: selectedUploadFiles.length }));
      setSelectedUploadFiles(null);
      setUploadDescription('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await fetchCaseFiles();
      if (onFilesChanged) onFilesChanged();
    } catch (err: any) {
      setUploadError(err.message || t('vault.fileUploadFailed'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleVerifyIntegrity = async (fileId: string) => {
    setVerifyingId(fileId);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/files/${fileId}/verify`, {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const result = await res.json();
        setVerificationResults(prev => ({ ...prev, [fileId]: result }));
        await fetchCaseFiles();
      }
    } catch (err) {
      console.error('Integrity verification failed:', err);
    } finally {
      setVerifyingId(null);
    }
  };

  const handleTestTamper = async (fileId: string) => {
    setVerifyingId(fileId);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/files/${fileId}/test-tamper`, {
        method: 'POST',
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        // Automatically re-verify integrity to demonstrate live alert detection
        await handleVerifyIntegrity(fileId);
        await fetchCaseFiles();
        if (onFilesChanged) onFilesChanged();
      }
    } catch (err) {
      console.error('Tamper toggle failed:', err);
    } finally {
      setVerifyingId(null);
    }
  };

  const handlePreview = async (fileId: string) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/files/${fileId}/preview`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setPreviewFile(data);
      } else {
        const err = await res.json().catch(() => ({ detail: t('vault.previewUnavailable') }));
        setPreviewError(err.detail || t('vault.couldNotLoadPreview'));
      }
    } catch (err: any) {
      setPreviewError(err.message || t('vault.errorFetchingPreview'));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = async (fileId: string, filename: string) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('threatshield_token');
      const res = await fetch(`/api/cases/${caseId}/files/${fileId}/download`, {
        headers: { ...(token ? { 'Accept-Language': currentLang(), Authorization: `Bearer ${token}` } : {}) }
      });
      if (!res.ok) throw new Error(t('vault.downloadFailed'));
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      console.error('Download error:', err);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 2500);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      {/* Upload Box */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center gap-2 mb-3">
          <UploadCloud className="w-5 h-5 text-electricCyan" />
          <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
            {t('vault.ingestCaseFilesForensicEvidence')}
          </h3>
          <span className="text-xs text-secondaryText ml-auto font-mono">
            {t('vault.cryptographicSha256Vault')}
          </span>
        </div>

        {uploadError && (
          <div className="mb-3 p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadSuccess && (
          <div className="mb-3 p-3 rounded-lg bg-statusGreenBg border border-statusGreenBorder text-xs text-statusGreenText flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{uploadSuccess}</span>
          </div>
        )}

        <form onSubmit={handleUploadSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-secondaryText uppercase tracking-wider mb-1">
                {t('vault.documentCategory')}
              </label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
              >
                <option value="evidence_screenshot">{t('vault.evidenceScreenshotVisual')}</option>
                <option value="bank_statement">{t('vault.officialBankAccountStatement')}</option>
                <option value="log_file">{t('vault.serverGatewayLogFile')}</option>
                <option value="email_header">{t('vault.emlRfc822EmailArtifact')}</option>
                <option value="legal_seizure_memo">{t('vault.section91CrpcNoticeSeizureMemo')}</option>
                <option value="victim_complaint">{t('vault.complainantSignedDocument')}</option>
                <option value="other">{t('vault.otherForensicArtifact')}</option>
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-secondaryText uppercase tracking-wider mb-1">
                {t('vault.fileSelectorPdfDocxCsvLog')}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => setSelectedUploadFiles(e.target.files)}
                className="w-full text-xs text-secondaryText file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-secondaryBg file:text-electricCyan hover:file:bg-cardBg cursor-pointer border border-shieldBorder rounded-lg p-1"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <Button
                type="submit"
                variant="primary"
                isLoading={isUploading}
                disabled={isUploading || !selectedUploadFiles || selectedUploadFiles.length === 0}
                className="w-full text-xs font-semibold py-2"
              >
                {t('vault.ingestSealSha256')}
              </Button>
            </div>
          </div>

          <div>
            <input
              type="text"
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              placeholder={t('vault.custodyMetadataNoteEGExtracted')}
              className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText focus:outline-none focus:border-electricCyan"
            />
          </div>
        </form>
      </div>

      {/* USB / Pen Drive Physical Evidence Acquisition Station */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[#DCE5D4] dark:bg-[#27372C] text-[#1B3322] dark:text-[#A8C7AF] border border-[#B8C4B0] dark:border-[#3D4E43]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-forestGreen uppercase tracking-wider">
                {t('vault.physicalStorageUsbPenDriveAcquisition')}
              </h3>
              <p className="text-xs text-secondaryText">
                {t('vault.forensicWriteBlockedDiskImagingSha')}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant={showUsbIntake ? 'secondary' : 'primary'}
            onClick={() => setShowUsbIntake(!showUsbIntake)}
            className="text-xs font-semibold"
          >
            {showUsbIntake ? t('vault.hideAcquisitionConsole') : t('vault.acquireUsbDeviceImage')}
          </Button>
        </div>

        {usbError && (
          <div className="mt-3 p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{usbError}</span>
          </div>
        )}

        {usbFeedback && (
          <div className="mt-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>{usbFeedback.message || t('vault.usbAcquisitionSuccessfullyCompleted')}</span>
            </div>
            {usbFeedback.acquisition && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px] text-secondaryText">
                <div>{t('vault.deviceId')}{' '}<span className="text-primaryText font-bold">{usbFeedback.acquisition.device_id}</span></div>
                <div>{t('vault.serial')}{' '}<span className="text-primaryText">{usbFeedback.acquisition.serial_number}</span></div>
                <div>{t('vault.filesystem')}{' '}<span className="text-primaryText">{usbFeedback.acquisition.filesystem_type}</span></div>
                <div>{t('vault.sha256Seal')}{' '}<span className="text-electricCyan">{usbFeedback.acquisition.sha256_seal?.substring(0, 12)}...</span></div>
              </div>
            )}
            {usbFeedback.extracted_indicators && (
              <div className="pt-2 border-t border-emerald-500/20 text-[11px]">
                <span className="font-bold text-primaryText block mb-1">{t('vault.extractedHostNetworkIndicators0Fabricated')}</span>
                <div className="flex flex-wrap gap-2">
                  {usbFeedback.extracted_indicators.ip_addresses?.map((ip: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-cardBg border border-shieldBorder font-mono text-electricCyan">{t('vault.ip', { ip })}</span>
                  ))}
                  {usbFeedback.extracted_indicators.vpa_accounts?.map((vpa: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-cardBg border border-shieldBorder font-mono text-emerald-400">{t('vault.vpa', { vpa })}</span>
                  ))}
                  {usbFeedback.extracted_indicators.domains_urls?.map((url: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-cardBg border border-shieldBorder font-mono text-statusYellowText">{t('vault.url', { url })}</span>
                  ))}
                  {(!usbFeedback.extracted_indicators.ip_addresses?.length && !usbFeedback.extracted_indicators.vpa_accounts?.length && !usbFeedback.extracted_indicators.domains_urls?.length) && (
                    <span className="text-secondaryText italic">{t('vault.noSuspiciousIndicatorsFoundInRaw')}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {showUsbIntake && (
          <form onSubmit={handleUsbIngest} className="mt-4 p-4 rounded-xl bg-secondaryBg/30 border border-shieldBorder space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.deviceIdLabel')}</label>
                <input
                  type="text"
                  value={usbDeviceId}
                  onChange={(e) => setUsbDeviceId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.hardwareSerialNumber')}</label>
                <input
                  type="text"
                  value={usbSerial}
                  onChange={(e) => setUsbSerial(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.filesystemType')}</label>
                <select
                  value={usbFilesystem}
                  onChange={(e) => setUsbFilesystem(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText"
                >
                  <option value="FAT32">{t('vault.fat32')}</option>
                  <option value="NTFS">{t('vault.ntfs')}</option>
                  <option value="exFAT">{t('vault.exfat')}</option>
                  <option value="ext4">{t('vault.ext4Linux')}</option>
                  <option value="Raw Image">{t('vault.rawBitstream')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.hardwareVendor')}</label>
                <input
                  type="text"
                  value={usbVendor}
                  onChange={(e) => setUsbVendor(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.storageModel')}</label>
                <input
                  type="text"
                  value={usbModel}
                  onChange={(e) => setUsbModel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">{t('vault.volumeLabel')}</label>
                <input
                  type="text"
                  value={usbVolumeLabel}
                  onChange={(e) => setUsbVolumeLabel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-inputBg border border-shieldBorder text-xs text-primaryText"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-semibold text-secondaryText mb-1">
                  {t('vault.uploadForensicImageArchiveZipDd')}
                </label>
                <input
                  ref={usbFileInputRef}
                  type="file"
                  onChange={(e) => setUsbFile(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-xs text-secondaryText file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-secondaryBg file:text-electricCyan hover:file:bg-cardBg"
                  required
                />
              </div>

              <div className="sm:col-span-5 flex items-center justify-between gap-2 pt-2 sm:pt-0">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-primaryText">
                  <input
                    type="checkbox"
                    checked={usbWriteBlocked}
                    onChange={(e) => setUsbWriteBlocked(e.target.checked)}
                    className="rounded border-shieldBorder text-electricCyan"
                  />
                  <span className="font-semibold text-[11px]">{t('vault.integrityVerifiedSimulatedWriteBlockerIntake')}</span>
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isIngestingUsb}
                  className="text-xs font-semibold shrink-0"
                >
                  {t('vault.ingestSealUsb')}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Files List Table */}
      <div className="p-5 rounded-2xl bg-cardBg border border-shieldBorder shadow-card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-electricCyan" />
            <h3 className="text-sm font-bold text-primaryText uppercase tracking-wider">
              {t('vault.caseEvidenceDocumentsFiles', { count: files.length })}
            </h3>
          </div>
          <button
            type="button"
            onClick={fetchCaseFiles}
            className="p-1.5 rounded-lg hover:bg-secondaryBg text-secondaryText hover:text-primaryText transition text-xs flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />{' '}{t('common.refreshVault')}
          </button>
        </div>

        {previewError && (
          <div className="mb-4 p-3 rounded-lg bg-statusRedBg border border-statusRedBorder text-xs text-statusRedText flex items-center justify-between">
            <span>{previewError}</span>
            <button type="button" onClick={() => setPreviewError(null)} className="underline ml-2">{t('common.dismiss')}</button>
          </div>
        )}

        {isLoading ? (
          <div className="py-12 text-center text-secondaryText text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-electricCyan" />
            {t('vault.loadingCaseDocuments')}
          </div>
        ) : files.length === 0 ? (
          <div className="py-12 text-center text-secondaryText text-xs border border-dashed border-shieldBorder/70 rounded-xl p-8">
            <File className="w-10 h-10 mx-auto mb-2 opacity-30 text-secondaryText" />
            <p className="font-semibold text-primaryText mb-1">{t('vault.noDocumentsUploadedYet')}</p>
            <p className="text-secondaryText">{t('vault.uploadVictimScreenshotsBankStatementsServer')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondaryBg/60 text-secondaryText uppercase tracking-wider text-[10px] border-b border-shieldBorder">
                <tr>
                  <th className="py-2.5 px-3">{t('vault.fileNameCategory')}</th>
                  <th className="py-2.5 px-3">{t('vault.size')}</th>
                  <th className="py-2.5 px-3">{t('vault.sha256DigestCustodyBaseline')}</th>
                  <th className="py-2.5 px-3">{t('vault.integrityStatus')}</th>
                  <th className="py-2.5 px-3">{t('vault.uploadedBy')}</th>
                  <th className="py-2.5 px-3 text-right">{t('vault.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-shieldBorder/40">
                {files.map((file) => {
                  const verifyResult = verificationResults[file.id];
                  const testOn = file.is_tampered;
                  const checkFailed = verifyResult && !verifyResult.verified;

                  return (
                    <tr key={file.id} className="hover:bg-secondaryBg/30 transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded bg-secondaryBg text-electricCyan shrink-0">
                            <FileCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-primaryText truncate max-w-xs">{file.filename}</div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <Badge variant="cyan" className="text-[9px] py-0 px-1.5">
                                {label(file.category)}
                              </Badge>
                              <span className="text-[10px] text-secondaryText font-mono">v{file.version}.0</span>
                            </div>
                            {file.description && (
                              <p className="text-[10px] text-secondaryText italic truncate max-w-xs mt-0.5">
                                {file.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-secondaryText text-[11px]">
                        {formatBytes(file.file_size_bytes)}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-secondaryText">
                          <span title={file.file_hash_sha256}>
                            {file.file_hash_sha256.substring(0, 10)}...{file.file_hash_sha256.substring(54)}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(file.file_hash_sha256)}
                            className="p-1 text-secondaryText hover:text-electricCyan transition rounded"
                            title={t('vault.copyFullSha256Hash')}
                          >
                            {copiedHash === file.file_hash_sha256 ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {!verifyResult ? (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondaryBg text-secondaryText border border-shieldBorder text-[10px] font-bold">
                            {testOn ? t('vault.notCheckedTamperTestOn') : t('common.notChecked')}
                          </div>
                        ) : checkFailed ? (
                          <div title={verifyResult.detail} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-statusRedBg text-statusRedText border border-statusRedBorder text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3 text-shieldCritical" />
                            {verifyResult.simulated ? t('vault.tamperDetectedTest')
                              : verifyResult.status === 'TAMPER_DETECTED' ? t('vault.tamperDetected')
                              : verifyResult.status === 'FILE_MISSING' ? t('vault.fileMissing') : t('vault.fileCouldNotBeRead')}
                          </div>
                        ) : (
                          <div title={verifyResult.detail} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-statusGreenBg text-statusGreenText border border-statusGreenBorder text-[10px] font-bold">
                            <ShieldCheck className="w-3 h-3 text-emerald-400" />
                            {t('vault.sha256Matched')}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-secondaryText text-[11px]">
                        <div className="text-primaryText font-medium">{file.uploaded_by_name || 'Investigator'}</div>
                        <div className="text-[10px] font-mono text-secondaryText">
                          {new Date(file.created_at).toLocaleDateString(dateLocale())}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Preview */}
                          <button
                            type="button"
                            onClick={() => handlePreview(file.id)}
                            disabled={previewLoading}
                            className="p-1.5 rounded-lg bg-secondaryBg hover:bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText transition"
                            title={t('vault.safeInlinePreview')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Download */}
                          <button
                            type="button"
                            onClick={() => handleDownload(file.id, file.filename)}
                            className="p-1.5 rounded-lg bg-secondaryBg hover:bg-cardBg border border-shieldBorder text-secondaryText hover:text-primaryText transition"
                            title={t('vault.downloadOriginalFile')}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          {/* Verify SHA-256 */}
                          <button
                            type="button"
                            onClick={() => handleVerifyIntegrity(file.id)}
                            disabled={verifyingId === file.id}
                            className="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold transition flex items-center gap-1"
                            title={t('vault.recalculateSha256AndVerifyAgainst')}
                          >
                            {verifyingId === file.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3 h-3" />
                            )}
                            {t('common.verify')}
                          </button>

                          {/* Test Tamper */}
                          <button
                            type="button"
                            onClick={() => handleTestTamper(file.id)}
                            disabled={verifyingId === file.id}
                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition border ${
                              testOn
                                ? 'bg-statusYellowBg text-statusYellowText border-statusYellowBorder hover:bg-statusYellowBg'
                                : 'bg-statusRedBg text-statusRedText border-statusRedBorder hover:bg-statusRedBg'
                            }`}
                            title={t('vault.simulateFileTamperingToTestThe')}
                          >
                            {testOn ? t('vault.endTest') : t('vault.testTamper')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* File Preview Modal */}
      {previewFile && (
        <Modal
          isOpen={!!previewFile}
          onClose={() => setPreviewFile(null)}
          title={t('vault.filePreview', { filename: previewFile.filename })}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-secondaryBg border border-shieldBorder">
              <div>
                <span className="text-secondaryText">{t('vault.mimeType')}</span>{' '}
                <span className="font-mono text-primaryText">{previewFile.mime_type}</span>
              </div>
              <div>
                <Badge variant="cyan">{label(previewFile.category)}</Badge>
              </div>
            </div>

            {previewFile.is_image && previewFile.preview_data ? (
              <div className="rounded-lg border border-shieldBorder overflow-hidden bg-black/40 p-2 text-center">
                <img
                  src={previewFile.preview_data}
                  alt={previewFile.filename}
                  className="max-h-96 mx-auto object-contain rounded"
                />
              </div>
            ) : previewFile.is_text && previewFile.preview_data ? (
              <div className="p-3 rounded-lg bg-inputBg border border-shieldBorder font-mono text-xs text-primaryText whitespace-pre-wrap max-h-96 overflow-y-auto leading-relaxed">
                {previewFile.preview_data}
              </div>
            ) : (
              <div className="p-6 text-center text-secondaryText text-xs border border-dashed border-shieldBorder rounded-lg">
                <Lock className="w-8 h-8 mx-auto mb-2 opacity-50 text-electricCyan" />
                <p className="font-semibold text-primaryText">{t('vault.binaryDocumentPdfOfficeArchive')}</p>
                <p className="mt-1">
                  {t('vault.previewRestrictedInSandboxViewFor')}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPreviewFile(null)}
              >
                {t('vault.closePreview')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
