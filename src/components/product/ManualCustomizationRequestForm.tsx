"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { friendlyErrorMessage } from "@/lib/errors";
import { notify } from "@/components/ui/ToastProvider";

const CLIENT_API_URL =
  (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api").replace(/\/$/, "");

const ALLOWED_EXTENSIONS = new Set(["png", "jpg", "jpeg", "svg"]);
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/svg+xml",
]);
const MAX_LOGO_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VOICE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface ManualRequestSubmittedRecord {
  id: string;
  requestCode: string;
  createdAt: string;
}

interface ManualCustomizationRequestFormProps {
  productId: string;
  productSlug: string;
  productName: string;
  selectedColors: Array<{ colorName: string; colorHex: string }>;
}

interface SavedPendingHelpDraft {
  instructions: string;
  voiceTranscript?: string;
  voiceDurationSec?: number;
  voiceDataUrl?: string | null;
  voiceFileName?: string | null;
  voiceMimeType?: string | null;
  logoDataUrl?: string | null;
  logoFileName?: string | null;
  logoS3Key?: string | null;
  logoS3Url?: string | null;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(blob);
  });
}

export function ManualCustomizationRequestForm({
  productId,
  productSlug,
  productName,
  selectedColors,
}: ManualCustomizationRequestFormProps) {
  const { user, token } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingKey = `teeszone_pending_help_req_${productSlug}`;

  const [instructions, setInstructions] = useState("");

  // Logo state
  const [logoFileName, setLogoFileName] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoS3Key, setLogoS3Key] = useState<string | null>(null);
  const [logoS3Url, setLogoS3Url] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  // Voice recording state
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const [recordingStatus, setRecordingStatus] = useState<
    "idle" | "recording" | "paused" | "recorded"
  >("idle");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceDataUrl, setVoiceDataUrl] = useState<string | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [voiceFileName, setVoiceFileName] = useState<string | null>(null);
  const [voiceMimeType, setVoiceMimeType] = useState<string | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authPromptVisible, setAuthPromptVisible] = useState(false);
  const [restoredNotice, setRestoredNotice] = useState(false);
  const [submittedRequest, setSubmittedRequest] =
    useState<ManualRequestSubmittedRecord | null>(null);

  // Restore saved pre-login inputs / logo / voice note when returning from login
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = sessionStorage.getItem(pendingKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as SavedPendingHelpDraft;
        if (parsed.instructions) setInstructions(parsed.instructions);
        if (parsed.voiceTranscript) setVoiceTranscript(parsed.voiceTranscript);
        if (parsed.logoFileName) setLogoFileName(parsed.logoFileName);
        if (parsed.logoS3Key) setLogoS3Key(parsed.logoS3Key);
        if (parsed.logoS3Url) setLogoS3Url(parsed.logoS3Url);
        if (parsed.logoDataUrl) {
          setLogoDataUrl(parsed.logoDataUrl);
          setLocalPreviewUrl(parsed.logoDataUrl);
        }
        if (parsed.voiceDataUrl) {
          setVoiceDataUrl(parsed.voiceDataUrl);
          setVoicePreviewUrl(parsed.voiceDataUrl);
          setVoiceFileName(parsed.voiceFileName || "voice-note.webm");
          setVoiceMimeType(parsed.voiceMimeType || "audio/webm");
          setRecordingSeconds(parsed.voiceDurationSec || 0);
          setRecordingStatus("recorded");
        }
        setRestoredNotice(true);
        if (user) {
          sessionStorage.removeItem(pendingKey);
        }
      } catch {
        // Ignore corrupt draft
      }
    });
    return () => {
      active = false;
    };
  }, [pendingKey, user]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (localPreviewUrl && localPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(localPreviewUrl);
      }
      if (voicePreviewUrl && voicePreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(voicePreviewUrl);
      }
    };
  }, [localPreviewUrl, voicePreviewUrl]);

  const clearUploadedLogo = () => {
    if (localPreviewUrl && localPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setLogoFile(null);
    setLogoFileName(null);
    setLogoDataUrl(null);
    setLogoS3Key(null);
    setLogoS3Url(null);
    setLocalPreviewUrl(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const uploadLogoBinary = async (
    payload: { file?: File; dataUrl?: string; fileName?: string },
    authToken: string
  ): Promise<{ url: string; s3Key: string; originalFileName: string }> => {
    if (payload.dataUrl && !payload.file) {
      const res = await fetch(`${CLIENT_API_URL}/customization-requests/upload-logo`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          dataUrl: payload.dataUrl,
          fileName: payload.fileName || "company-logo.png",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.s3Key) {
        throw new Error(
          friendlyErrorMessage(
            json?.message || json?.description,
            "We couldn't upload your logo. Please check the file and try again."
          )
        );
      }
      return json.data;
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${CLIENT_API_URL}/customization-requests/upload-logo`);
      xhr.setRequestHeader("Authorization", `Bearer ${authToken}`);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          setUploadProgress(Math.min(95, Math.max(10, Math.round((ev.loaded / ev.total) * 100))));
        }
      };
      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300 && json?.data?.s3Key) {
            resolve(json.data);
          } else {
            reject(
              new Error(
                friendlyErrorMessage(
                  json?.message || json?.description,
                  "We couldn't upload your logo. Please check the file and try again."
                )
              )
            );
          }
        } catch {
          reject(new Error("We couldn't upload your logo. Please check the file and try again."));
        }
      };
      xhr.onerror = () =>
        reject(new Error("We couldn't upload your logo. Please check your connection and try again."));

      const formData = new FormData();
      if (payload.file) {
        formData.append("file", payload.file, payload.file.name);
      }
      xhr.send(formData);
    });
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setSubmittedRequest(null);

    const ext = file.name.toLowerCase().split(".").pop() || "";
    const mimeOk = !file.type || ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
    if (!ALLOWED_EXTENSIONS.has(ext) || !mimeOk) {
      const msg = "Please upload a valid PNG, JPG, JPEG, or SVG logo file.";
      setErrorMsg(msg);
      notify.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
      const msg = "Logo file size must be under 10 MB.";
      setErrorMsg(msg);
      notify.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (localPreviewUrl && localPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    const blobUrl = URL.createObjectURL(file);
    setLocalPreviewUrl(blobUrl);
    setLogoFile(file);
    setLogoFileName(file.name);
    setLogoS3Key(null);
    setLogoS3Url(null);

    // Cache lightweight base64 copy for pre-login preservation if needed
    blobToDataUrl(file)
      .then((dUrl) => {
        if (dUrl.length < 3_500_000) setLogoDataUrl(dUrl);
      })
      .catch(() => {});

    // Upload immediately to S3 if authenticated; otherwise keep local preview & preserve across login
    if (token) {
      setUploadProgress(5);
      setIsUploadingLogo(true);
      try {
        const uploaded = await uploadLogoBinary({ file }, token);
        setLogoS3Key(uploaded.s3Key);
        setLogoS3Url(uploaded.url);
        setLogoFileName(uploaded.originalFileName || file.name);
        setUploadProgress(100);
      } catch (err) {
        const msg = friendlyErrorMessage(
          err,
          "We couldn't upload your logo. Please check the file and try again."
        );
        setErrorMsg(msg);
        notify.error(msg);
        clearUploadedLogo();
      } finally {
        setIsUploadingLogo(false);
      }
    }
  };

  // ---------- Voice Recording Controls ----------

  const stopSpeechRecognition = () => {
    try {
      recognitionRef.current?.stop();
    } catch {}
    recognitionRef.current = null;
  };

  const startSpeechRecognition = () => {
    if (typeof window === "undefined") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";
      let finalized = "";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalized += `${t} `;
          else interim += t;
        }
        const combined = `${finalized}${interim}`.trim();
        if (combined) setVoiceTranscript(combined);
      };
      rec.onerror = () => {};
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // Speech recognition optional
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const msg = "Voice recording isn't supported in this browser. You can still type your requirements.";
      setErrorMsg(msg);
      notify.error(msg);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const supportedType = preferredTypes.find(
        (t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)
      );
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stopSpeechRecognition();
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        const mime = (recorder.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size > MAX_VOICE_BYTES) {
          notify.error("Voice recording exceeds the 15 MB limit. Please record a shorter note.");
          setRecordingStatus("idle");
          setRecordingSeconds(0);
          return;
        }
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
        const fileName = `voice-note-${Date.now()}.${ext}`;
        if (voicePreviewUrl && voicePreviewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(voicePreviewUrl);
        }
        setVoiceBlob(blob);
        setVoiceMimeType(mime);
        setVoiceFileName(fileName);
        setVoicePreviewUrl(URL.createObjectURL(blob));
        blobToDataUrl(blob)
          .then((dUrl) => setVoiceDataUrl(dUrl))
          .catch(() => {});
        setRecordingStatus("recorded");
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setVoiceTranscript("");
      setRecordingStatus("recording");
      startSpeechRecognition();

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      const msg = "Microphone access was denied. Please allow microphone permission or type your requirements.";
      setErrorMsg(msg);
      notify.error(msg);
    }
  };

  const handlePauseResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === "recording" && typeof rec.pause === "function") {
      rec.pause();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecordingStatus("paused");
    } else if (rec.state === "paused" && typeof rec.resume === "function") {
      rec.resume();
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
      setRecordingStatus("recording");
    }
  };

  const handleStopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
  };

  const clearVoiceRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopSpeechRecognition();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (voicePreviewUrl && voicePreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceBlob(null);
    setVoiceDataUrl(null);
    setVoicePreviewUrl(null);
    setVoiceFileName(null);
    setVoiceMimeType(null);
    setVoiceTranscript("");
    setRecordingSeconds(0);
    setRecordingStatus("idle");
  };

  const uploadVoiceNote = async (authToken: string) => {
    if (!voiceBlob && !voiceDataUrl) return null;
    const formData = new FormData();
    if (voiceBlob) {
      formData.append("file", voiceBlob, voiceFileName || "voice-note.webm");
      const res = await fetch(`${CLIENT_API_URL}/customization-requests/upload-voice`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.s3Key) {
        throw new Error(
          friendlyErrorMessage(
            json?.message || json?.description,
            "We couldn't upload your voice recording. Please try again."
          )
        );
      }
      return json.data as {
        url: string;
        s3Key: string;
        originalFileName: string;
        contentType: string;
        sizeBytes: number;
      };
    }

    const res = await fetch(`${CLIENT_API_URL}/customization-requests/upload-voice`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        dataUrl: voiceDataUrl,
        fileName: voiceFileName || "voice-note.webm",
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.data?.s3Key) {
      throw new Error(
        friendlyErrorMessage(
          json?.message || json?.description,
          "We couldn't upload your voice recording. Please try again."
        )
      );
    }
    return json.data as {
      url: string;
      s3Key: string;
      originalFileName: string;
      contentType: string;
      sizeBytes: number;
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setAuthPromptVisible(false);

    if (isUploadingLogo) {
      setErrorMsg("Please wait for your logo upload to finish.");
      return;
    }
    if (recordingStatus === "recording" || recordingStatus === "paused") {
      setErrorMsg("Please stop your voice recording before submitting.");
      return;
    }

    const trimmedInstructions = instructions.trim();
    const hasLogo = Boolean(logoFile || logoDataUrl || logoS3Url);
    const hasVoice = Boolean(voiceBlob || voiceDataUrl);

    if (trimmedInstructions.length < 3 && !hasLogo && !hasVoice) {
      setErrorMsg("Please describe your requirements, upload a logo, or record a voice note.");
      return;
    }

    // Require login before submitting; preserve entered requirements, logo, and voice recording
    if (!user || !token) {
      try {
        const draftToSave: SavedPendingHelpDraft = {
          instructions: trimmedInstructions,
          voiceTranscript,
          voiceDurationSec: recordingSeconds,
          voiceDataUrl: voiceDataUrl && voiceDataUrl.length < 3_500_000 ? voiceDataUrl : null,
          voiceFileName,
          voiceMimeType,
          logoDataUrl,
          logoFileName,
          logoS3Key,
          logoS3Url,
        };
        sessionStorage.setItem(pendingKey, JSON.stringify(draftToSave));
      } catch {
        // Storage quota best-effort
      }
      setAuthPromptVisible(true);
      notify.info("Please log in or register to submit your request. We've saved your entered details.");
      return;
    }

    setIsSubmitting(true);
    try {
      let finalLogoKey = logoS3Key;
      let finalLogoUrl = logoS3Url;
      let finalLogoName = logoFileName;

      if (!finalLogoUrl && (logoFile || logoDataUrl)) {
        const uploadedLogo = await uploadLogoBinary(
          {
            file: logoFile || undefined,
            dataUrl: !logoFile ? logoDataUrl || undefined : undefined,
            fileName: logoFileName || undefined,
          },
          token
        );
        finalLogoKey = uploadedLogo.s3Key;
        finalLogoUrl = uploadedLogo.url;
        finalLogoName = uploadedLogo.originalFileName;
      }

      let voiceUpload: {
        url: string;
        s3Key: string;
        originalFileName: string;
        contentType: string;
        sizeBytes: number;
      } | null = null;
      if (hasVoice) {
        voiceUpload = await uploadVoiceNote(token);
      }

      const res = await fetch(`${CLIENT_API_URL}/customization-requests`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId,
          productSlug,
          productName,
          selectedColors,
          instructions: trimmedInstructions,
          logoFileName: finalLogoName,
          logoS3Key: finalLogoKey,
          logoS3Url: finalLogoUrl,
          voiceFileName: voiceUpload?.originalFileName || null,
          voiceS3Key: voiceUpload?.s3Key || null,
          voiceS3Url: voiceUpload?.url || null,
          voiceMimeType: voiceUpload?.contentType || voiceMimeType || null,
          voiceSizeBytes: voiceUpload?.sizeBytes ?? voiceBlob?.size ?? null,
          voiceDurationSec: recordingSeconds > 0 ? recordingSeconds : null,
          voiceTranscript: voiceTranscript.trim() || null,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          friendlyErrorMessage(
            json?.message || json?.description || `status ${res.status}`,
            "We couldn't submit your request right now. Please try again."
          )
        );
      }

      const reqData = json?.data?.request;
      setSubmittedRequest({
        id: reqData?.id || "",
        requestCode: reqData?.requestCode || "Submitted",
        createdAt: reqData?.createdAt || new Date().toISOString(),
      });
      notify.success(`Request ${reqData?.requestCode || ""} sent successfully!`);
      setInstructions("");
      setRestoredNotice(false);
      clearUploadedLogo();
      clearVoiceRecording();
      try {
        sessionStorage.removeItem(pendingKey);
      } catch {}
    } catch (err) {
      const msg = friendlyErrorMessage(
        err,
        "We couldn't submit your request right now. Please try again."
      );
      setErrorMsg(msg);
      notify.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolvedPreviewSrc =
    localPreviewUrl ||
    (logoS3Url
      ? logoS3Url.startsWith("/api/")
        ? `${CLIENT_API_URL.replace(/\/api$/, "")}${logoS3Url}`
        : logoS3Url
      : null);

  const returnNextUrl = pathname || `/products/${productSlug}`;

  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-bold text-ink">
          Need Help With Customization?
        </h3>
        {selectedColors.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-body">
            <span>Selected:</span>
            <span className="font-semibold text-ink">
              {selectedColors.map((c) => c.colorName).join(", ")}
            </span>
          </span>
        )}
      </div>

      {restoredNotice && !submittedRequest && (
        <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-[#80011F]">
          Your previously entered customization requirements have been restored.
        </div>
      )}

      {submittedRequest ? (
        <div className="mt-3.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 size={17} className="text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm">Customization Request Received</p>
              <p>
                Request ID:{" "}
                <span className="font-mono font-bold text-[#80011F]">
                  {submittedRequest.requestCode}
                </span>
              </p>
              <p className="text-emerald-800">
                Our design team will review your requirements and contact you shortly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubmittedRequest(null)}
            className="text-xs font-semibold text-[#80011F] underline underline-offset-2 cursor-pointer"
          >
            Submit another customization request
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          {/* A & B: Share Your Requirements with embedded Voice Note recorder */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="req-instructions" className="block text-xs font-semibold text-ink">
                Share Your Requirements
              </label>
              <span className="text-[11px] text-body">Type or record a voice note</span>
            </div>

            <div className="relative rounded-xl border border-line bg-white focus-within:border-[#80011F] transition-colors">
              <textarea
                id="req-instructions"
                rows={4}
                value={instructions}
                onChange={(e) => {
                  if (errorMsg) setErrorMsg(null);
                  setInstructions(e.target.value);
                }}
                placeholder="Describe your T-shirt customization requirements, including logo placement, front/back/left/right positions, collar tipping, sleeve tipping, T-shirt colours, printing or embroidery requirements..."
                className="w-full resize-y rounded-t-xl bg-transparent px-3.5 pt-2.5 pb-12 text-xs sm:text-sm text-ink placeholder:text-body/60 focus:outline-hidden"
              />

              {/* Voice Note Controls Inside Input Field */}
              <div className="absolute bottom-2 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/50 bg-white/95">
                {recordingStatus === "idle" && (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-3 py-1 text-[11px] font-medium text-ink hover:border-[#80011F] hover:text-[#80011F] transition-colors cursor-pointer"
                    aria-label="Record voice note"
                  >
                    <Mic size={13} className="text-[#80011F]" />
                    <span>Record Voice Note</span>
                  </button>
                )}

                {(recordingStatus === "recording" || recordingStatus === "paused") && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#80011F]">
                      <span
                        className={`h-2 w-2 rounded-full bg-red-600 ${
                          recordingStatus === "recording" ? "animate-pulse" : ""
                        }`}
                      />
                      <span>
                        {recordingStatus === "recording" ? "Recording" : "Paused"} ·{" "}
                        {formatDuration(recordingSeconds)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handlePauseResumeRecording}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink hover:border-[#80011F] cursor-pointer"
                    >
                      {recordingStatus === "recording" ? <Pause size={11} /> : <Play size={11} />}
                      <span>{recordingStatus === "recording" ? "Pause" : "Resume"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="inline-flex items-center gap-1 rounded-full bg-[#80011F] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#680119] cursor-pointer"
                    >
                      <Square size={10} />
                      <span>Stop</span>
                    </button>
                  </div>
                )}

                {recordingStatus === "recorded" && (
                  <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-medium">
                    <CheckCircle2 size={13} />
                    <span>Voice note recorded ({formatDuration(recordingSeconds)})</span>
                  </div>
                )}
              </div>
            </div>

            {/* Recorded Audio Preview + Optional Speech Transcript */}
            {recordingStatus === "recorded" && voicePreviewUrl && (
              <div className="mt-2 rounded-xl border border-line bg-white p-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <audio controls src={voicePreviewUrl} className="h-9 flex-1 min-w-[200px]" />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleStartRecording()}
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-[#80011F] cursor-pointer"
                      title="Re-record voice note"
                    >
                      <RotateCcw size={12} />
                      <span>Re-record</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearVoiceRecording}
                      className="inline-flex items-center gap-1 rounded-lg p-1.5 text-body hover:bg-rose-50 hover:text-[#80011F] cursor-pointer"
                      aria-label="Delete voice recording"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {voiceTranscript && (
                  <p className="text-[11px] text-body bg-surface/60 rounded-lg px-2.5 py-1.5">
                    <strong className="text-ink">Transcript preview:</strong> {voiceTranscript}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Upload Company Logo */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
              className="hidden"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />

            {resolvedPreviewSrc && logoFileName ? (
              <div className="rounded-xl border border-line bg-white p-3 space-y-2">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolvedPreviewSrc}
                    alt={logoFileName}
                    className="h-12 w-12 rounded-lg border border-line bg-slate-50 object-contain p-1 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{logoFileName}</p>
                    <p className="text-[11px] text-body">
                      {isUploadingLogo
                        ? `Uploading logo (${uploadProgress}%)...`
                        : logoS3Url
                          ? "Uploaded & ready to submit"
                          : "Ready to submit"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isUploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-[#80011F] cursor-pointer disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={isUploadingLogo}
                      onClick={clearUploadedLogo}
                      aria-label="Remove logo"
                      className="rounded-lg p-1.5 text-body hover:bg-rose-50 hover:text-[#80011F] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {isUploadingLogo && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-[#80011F] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink/25 bg-white px-4 py-2.5 text-xs font-semibold text-ink hover:border-[#80011F] hover:text-[#80011F] transition-colors cursor-pointer"
              >
                <CloudUpload size={16} />
                <span>Upload Your Company Logo</span>
                <span className="text-[11px] font-normal text-body">(PNG, JPG, JPEG, SVG)</span>
              </button>
            )}
          </div>

          {authPromptVisible && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-[#80011F] space-y-2">
              <p className="font-semibold">
                Please log in or register to submit your customization request.
              </p>
              <p className="text-body">
                Your entered requirements, logo, and voice recording have been saved for when you return.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/login?next=${encodeURIComponent(returnNextUrl)}`)}
                  className="rounded-lg bg-[#80011F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#680119] cursor-pointer"
                >
                  Log In
                </button>
                <Link
                  href={`/register?next=${encodeURIComponent(returnNextUrl)}`}
                  className="rounded-lg border border-[#80011F]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#80011F] hover:bg-rose-50"
                >
                  Register
                </Link>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
              <AlertCircle size={15} className="text-rose-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isUploadingLogo}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-ink hover:bg-[#80011F] px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span>Sending Request...</span>
              </>
            ) : (
              <>
                <Send size={15} />
                <span>Send Customization Request</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
