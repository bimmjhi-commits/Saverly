import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Contact,
  Fingerprint,
  FolderCheck,
  HardDrive,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  getNativePermissionsStatus,
  isNativeAndroid,
  requestNativeAllFilesAccess,
  requestNativeContactsPermission,
  requestNativeNotificationPermissions,
  requestNativeSafStatusesFolder,
} from '../services/nativeBridge';
import {
  enrollBiometricCredential,
  getBiometricAvailabilityDetail,
} from '../utils/biometricHelper';

export type OnboardingStepId =
  | 'all_files'
  | 'notifications'
  | 'contacts'
  | 'saf_folder'
  | 'biometric';

export interface PermissionSnapshotState {
  allFilesAccess: boolean;
  notifications: boolean;
  contacts: boolean;
  safFolder: boolean;
  biometric: boolean;
  biometricSupported: boolean;
}

interface PermissionOnboardingScreenProps {
  onComplete: (snapshot: PermissionSnapshotState) => void;
}

interface StepDef {
  id: OnboardingStepId;
  title: string;
  subtitle: string;
  description: string;
  Icon: React.FC<{ className?: string }>;
}

const STEPS: StepDef[] = [
  {
    id: 'all_files',
    title: 'Akses Semua File',
    subtitle: 'Penyimpanan Perangkat',
    description:
      'Dibutuhkan agar SAVERLY dapat memindai, membaca, dan menyimpan foto, video, dokumen, serta media WhatsApp langsung ke penyimpanan lokal Anda.',
    Icon: HardDrive,
  },
  {
    id: 'notifications',
    title: 'Izin Notifikasi & Listener',
    subtitle: 'Penangkapan Pesan Real-Time',
    description:
      'Dibutuhkan untuk menangkap pesan WhatsApp yang masuk atau terhapus secara real-time serta menampilkan notifikasi peringatan kata kunci.',
    Icon: Bell,
  },
  {
    id: 'contacts',
    title: 'Izin Baca Kontak',
    subtitle: 'Foto Profil & Nama Kontak',
    description:
      'Dibutuhkan agar halaman Pesan dapat mencocokkan dan menampilkan foto profil asli serta nama kontak dari buku alamat HP Anda.',
    Icon: Contact,
  },
  {
    id: 'saf_folder',
    title: 'Pilih Folder Status WhatsApp',
    subtitle: 'Folder .Statuses (SAF)',
    description:
      'Pilih folder WhatsApp/Media/.Statuses melalui Storage Access Framework (SAF) agar Status foto & video terbaru bisa tampil dan disimpan tanpa kendala.',
    Icon: FolderCheck,
  },
  {
    id: 'biometric',
    title: 'Keamanan Sidik Jari',
    subtitle: 'BiometricPrompt Android',
    description:
      'Aktifkan izin sidik jari resmi perangkat Anda bila ingin menggunakan Kunci Aplikasi biometrik yang cepat dan aman.',
    Icon: Fingerprint,
  },
];

export const PermissionOnboardingScreen: React.FC<
  PermissionOnboardingScreenProps
> = ({ onComplete }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<PermissionSnapshotState>({
    allFilesAccess: false,
    notifications: false,
    contacts: false,
    safFolder: false,
    biometric: false,
    biometricSupported: false,
  });

  const refreshPermissions = useCallback(async () => {
    if (isNativeAndroid()) {
      const snap = await getNativePermissionsStatus();
      if (snap) {
        setStatus((prev) => ({
          allFilesAccess: snap.allFilesAccess,
          notifications: snap.notificationListener && snap.postNotifications,
          contacts: Boolean(snap.contacts),
          safFolder: Boolean(snap.safFolder),
          biometric: prev.biometric && Boolean(snap.biometricSupported),
          biometricSupported: Boolean(snap.biometricSupported),
        }));
      }
      return;
    }

    const bioDetail = await getBiometricAvailabilityDetail();
    const webNotif =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted';
    setStatus((prev) => ({
      ...prev,
      notifications: prev.notifications || webNotif,
      biometricSupported: bioDetail.available,
    }));
  }, []);

  useEffect(() => {
    void refreshPermissions();
  }, [refreshPermissions]);

  const advanceStep = () => {
    if (stepIndex + 1 < STEPS.length) {
      setStepIndex((i) => i + 1);
    } else {
      setShowSummary(true);
    }
  };

  const requestPermissionById = async (
    id: OnboardingStepId,
    advanceAfter: boolean
  ) => {
    setBusy(true);
    try {
      if (id === 'all_files') {
        if (isNativeAndroid()) {
          const snap = await requestNativeAllFilesAccess();
          if (snap) {
            setStatus((prev) => ({ ...prev, allFilesAccess: snap.allFilesAccess }));
          }
        } else {
          setStatus((prev) => ({ ...prev, allFilesAccess: true }));
        }
      } else if (id === 'notifications') {
        if (isNativeAndroid()) {
          const snap = await requestNativeNotificationPermissions();
          if (snap) {
            setStatus((prev) => ({
              ...prev,
              notifications: snap.notificationListener && snap.postNotifications,
            }));
          }
        } else {
          let granted = true;
          if (typeof window !== 'undefined' && 'Notification' in window) {
            try {
              const res = await Notification.requestPermission();
              granted = res === 'granted';
            } catch {
              granted = false;
            }
          }
          setStatus((prev) => ({ ...prev, notifications: granted }));
        }
      } else if (id === 'contacts') {
        if (isNativeAndroid()) {
          const snap = await requestNativeContactsPermission();
          if (snap) {
            setStatus((prev) => ({ ...prev, contacts: Boolean(snap.contacts) }));
          }
        } else {
          setStatus((prev) => ({ ...prev, contacts: true }));
        }
      } else if (id === 'saf_folder') {
        if (isNativeAndroid()) {
          const snap = await requestNativeSafStatusesFolder();
          if (snap) {
            setStatus((prev) => ({ ...prev, safFolder: Boolean(snap.safFolder) }));
          }
        } else {
          setStatus((prev) => ({ ...prev, safFolder: true }));
        }
      } else if (id === 'biometric') {
        const bioDetail = await getBiometricAvailabilityDetail();
        if (bioDetail.available) {
          const ok = await enrollBiometricCredential();
          setStatus((prev) => ({
            ...prev,
            biometricSupported: true,
            biometric: ok,
          }));
        } else {
          setStatus((prev) => ({
            ...prev,
            biometricSupported: false,
            biometric: false,
          }));
        }
      }
    } finally {
      setBusy(false);
      if (advanceAfter) {
        advanceStep();
      }
    }
  };

  const isGranted = (id: OnboardingStepId): boolean => {
    switch (id) {
      case 'all_files':
        return status.allFilesAccess;
      case 'notifications':
        return status.notifications;
      case 'contacts':
        return status.contacts;
      case 'saf_folder':
        return status.safFolder;
      case 'biometric':
        return status.biometric;
    }
  };

  const missingSteps = STEPS.filter((s) => {
    if (s.id === 'biometric' && !status.biometricSupported) return false;
    return !isGranted(s.id);
  });

  if (showSummary) {
    return (
      <div className="min-h-screen w-full bg-[#000000] text-white flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-[22px] bg-[#0A0A0A] border border-[#222222] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#141414] border border-[#262626] flex items-center justify-center shrink-0">
              {missingSteps.length === 0 ? (
                <ShieldCheck className="w-6 h-6 text-[#22C55E]" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-[#FF6B00]" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-mono text-[#888888] tracking-wider">
                RINGKASAN PERIZINAN
              </p>
              <h1 className="text-lg font-bold text-white">
                {missingSteps.length === 0
                  ? 'Semua Izin Sudah Aktif'
                  : `${missingSteps.length} Izin Belum Aktif`}
              </h1>
            </div>
          </div>

          {missingSteps.length > 0 && (
            <div className="rounded-xl bg-[#FF6B00]/10 border border-[#FF6B00]/40 px-3.5 py-3 text-xs text-[#FFB380] leading-relaxed">
              Beberapa izin masih nonaktif. Anda dapat mengaktifkannya kembali di bawah ini agar semua fitur SAVERLY berjalan maksimal.
            </div>
          )}

          <div className="space-y-2.5">
            {STEPS.map((step) => {
              const granted = isGranted(step.id);
              const unsupportedBio =
                step.id === 'biometric' && !status.biometricSupported;

              return (
                <div
                  key={step.id}
                  className="rounded-xl bg-[#121212] border border-[#222222] px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {granted ? (
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    ) : (
                      <XCircle
                        className={`w-4 h-4 shrink-0 ${
                          unsupportedBio ? 'text-[#888888]' : 'text-[#EF4444]'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {step.title}
                      </p>
                      <p className="text-[11px] text-[#888888]">
                        {unsupportedBio
                          ? 'Perangkat tidak mendukung sidik jari'
                          : granted
                            ? 'Aktif'
                            : 'Belum diaktifkan'}
                      </p>
                    </div>
                  </div>

                  {!granted && !unsupportedBio && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void requestPermissionById(step.id, false)}
                      className="px-3 py-1.5 rounded-lg bg-white text-black text-[11px] font-bold hover:bg-neutral-200 cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap"
                    >
                      Aktifkan
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onComplete(status)}
            className="w-full h-12 rounded-[14px] bg-[#FF6B00] text-black font-bold text-sm hover:bg-[#ff7f24] transition-colors cursor-pointer whitespace-nowrap"
          >
            {missingSteps.length === 0
              ? 'Masuk ke SAVERLY'
              : 'Lanjutkan ke Aplikasi'}
          </button>
        </div>
      </div>
    );
  }

  const currentStep = STEPS[stepIndex];
  const StepIcon = currentStep.Icon;
  const progressPct = Math.round(((stepIndex + 1) / STEPS.length) * 100);
  const currentGranted = isGranted(currentStep.id);
  const isBioStepUnsupported =
    currentStep.id === 'biometric' && !status.biometricSupported;

  return (
    <div className="min-h-screen w-full bg-[#000000] text-white flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-[22px] bg-[#0A0A0A] border border-[#222222] p-6 space-y-6">
        {/* Progress Indicator */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-white font-semibold">PERSIAPAN SAVERLY</span>
            <span className="text-[#888888] tabular-nums">
              Langkah {stepIndex + 1} dari {STEPS.length}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#1A1A1A] overflow-hidden">
            <div
              className="h-full bg-[#FF6B00] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <div className="flex flex-col items-center text-center space-y-4 py-2">
          <div className="w-16 h-16 rounded-2xl bg-[#121212] border border-[#262626] flex items-center justify-center">
            <StepIcon className="w-8 h-8 text-[#FF6B00]" />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-mono text-[#888888] tracking-wider">
              {currentStep.subtitle}
            </p>
            <h1 className="text-xl font-bold text-white text-balance">
              {currentStep.title}
            </h1>
          </div>

          <p className="text-sm text-[#AAAAAA] leading-relaxed">
            {currentStep.description}
          </p>

          {isBioStepUnsupported && (
            <div className="w-full rounded-xl bg-[#121212] border border-[#262626] px-4 py-3 text-xs text-[#888888]">
              Perangkat tidak mendukung sidik jari atau belum mendaftarkan sidik jari di pengaturan sistem.
            </div>
          )}

          {currentGranted && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Izin sudah aktif</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          {!isBioStepUnsupported ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void requestPermissionById(currentStep.id, true)}
              className="w-full h-12 rounded-[14px] bg-white text-black font-bold text-sm hover:bg-neutral-200 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {busy ? 'Memproses...' : currentGranted ? 'Lanjut' : 'Izinkan'}
            </button>
          ) : (
            <button
              type="button"
              onClick={advanceStep}
              className="w-full h-12 rounded-[14px] bg-white text-black font-bold text-sm hover:bg-neutral-200 transition-all cursor-pointer whitespace-nowrap"
            >
              Lanjut ke Ringkasan
            </button>
          )}

          {!isBioStepUnsupported && (
            <button
              type="button"
              disabled={busy}
              onClick={advanceStep}
              className="w-full h-11 rounded-[14px] bg-transparent border border-[#222222] text-xs font-semibold text-[#888888] hover:text-white hover:border-[#333333] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Lewati untuk sekarang
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
