import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Mail, ShieldCheck, RefreshCw, LogOut, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';

interface OtpVerificationModalProps {
  email: string;
  uid: string;
  onVerified: () => void;
  onSignOut: () => void;
}

export const OtpVerificationModal: React.FC<OtpVerificationModalProps> = ({
  email,
  uid,
  onVerified,
  onSignOut,
}) => {
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState<number>(60);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Automatically request initial OTP when component mounts
  useEffect(() => {
    sendOtpCode();
  }, []);

  // Cooldown timer interval
  useEffect(() => {
    let timer: any;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  const sendOtpCode = async () => {
    setError(null);
    setResending(true);
    setInfoMessage(null);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, uid }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send verification code.');
      }

      setInfoMessage(data.message || `Code sent to ${email}`);
      setCooldown(data.resendCooldown || 60);

      if (data.devOtp) {
        setDevCode(data.devOtp);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send OTP code.');
    } finally {
      setResending(false);
    }
  };

  const handleDigitChange = (index: number, value: string) => {
    // Only accept numeric inputs
    if (value && !/^\d+$/.test(value)) return;

    const newDigits = [...otpDigits];
    newDigits[index] = value.slice(-1); // keep last char if pasted
    setOtpDigits(newDigits);
    setError(null);

    // Auto-advance to next input box
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pastedData)) {
      const digits = pastedData.split('');
      setOtpDigits(digits);
      inputRefs.current[5]?.focus();
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const fullOtp = otpDigits.join('');

    if (fullOtp.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, uid, otp: fullOtp }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid verification code.');
      }

      setInfoMessage('Email verified successfully!');
      setTimeout(() => {
        onVerified();
      }, 500);
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please check the code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-2xl bg-card border border-white/10 p-6 shadow-2xl text-text relative overflow-hidden"
      >
        {/* Header Icon */}
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-2xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
            <ShieldCheck size={36} />
          </div>
        </div>

        {/* Title */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold font-serif tracking-tight text-text">Verify Your Email</h2>
          <p className="text-sm text-text-dim mt-2">
            We sent a 6-digit security code to:
          </p>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-1.5 rounded-full bg-card-light text-brand font-medium text-sm border border-white/5">
            <Mail size={14} />
            <span>{email}</span>
          </div>
        </div>

        {/* Development Helper Badge */}
        {devCode && (
          <div className="mb-4 p-3 rounded-xl bg-brand/10 border border-brand/30 text-center">
            <span className="text-xs text-brand font-semibold uppercase tracking-wider block">Dev Testing Mode OTP Code</span>
            <span className="text-xl font-mono font-bold text-brand tracking-widest">{devCode}</span>
          </div>
        )}

        {/* Info Message */}
        {infoMessage && !error && (
          <div className="mb-4 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 6-Digit Code Input */}
        <form onSubmit={handleVerify} className="space-y-6">
          <div className="flex justify-between gap-2 my-2">
            {otpDigits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  if (el) inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={idx === 0 ? handlePaste : undefined}
                className="w-12 h-14 text-center text-2xl font-bold font-mono rounded-xl bg-card-light border border-white/10 text-text focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none transition-all"
                autoFocus={idx === 0}
              />
            ))}
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              type="submit"
              disabled={loading || otpDigits.join('').length !== 6}
              className="w-full py-3.5 px-4 rounded-xl bg-brand text-black font-semibold flex items-center justify-center gap-2 hover:bg-brand-dark transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-brand/10"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Verify Account</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs text-text-dim">
              <button
                type="button"
                onClick={sendOtpCode}
                disabled={cooldown > 0 || resending}
                className="flex items-center gap-1.5 font-medium hover:text-brand transition-colors disabled:opacity-40 disabled:hover:text-text-dim"
              >
                <RefreshCw size={14} className={resending ? 'animate-spin' : ''} />
                <span>
                  {cooldown > 0 ? `Resend Code (${cooldown}s)` : 'Resend Code'}
                </span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-1 hover:text-red-400 transition-colors"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
