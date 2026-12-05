'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { User } from '@/types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

const GOOGLE_SCRIPT_ID = 'google-identity-services-script';
const PLACEHOLDERS = new Set(['', 'your_google_client_id', '<your_google_client_id>']);

const callbackStack: ((credential: string) => void)[] = [];
let gsiInitializedForClientId: string | null = null;
let gsiScriptPromise: Promise<void> | null = null;

function getClientId(): string {
  const raw = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
  return PLACEHOLDERS.has(raw) ? '' : raw;
}

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(GOOGLE_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google script')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = GOOGLE_SCRIPT_ID;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Failed to load Google Sign-In script'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

interface GoogleSignInButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  onSuccess?: (user: User) => void;
  onError?: (message: string) => void;
  showDivider?: boolean;
}

export default function GoogleSignInButton({
  text = 'continue_with',
  onSuccess,
  onError,
  showDivider = true,
}: GoogleSignInButtonProps) {
  const clientId = getClientId();
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);

  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!clientId) return;

    let cancelled = false;

    const handleCredential = async (credential: string) => {
      try {
        const user = await loginWithGoogle(credential);
        onSuccessRef.current?.(user);
      } catch (err: unknown) {
        onErrorRef.current?.(
          err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.'
        );
      }
    };

    callbackStack.push(handleCredential);

    loadGoogleScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !buttonContainerRef.current) return;

        if (gsiInitializedForClientId !== clientId) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: (response) => {
              const latest = callbackStack[callbackStack.length - 1];
              if (response?.credential && latest) {
                latest(response.credential);
              }
            },
            auto_select: false,
          });
          gsiInitializedForClientId = clientId;
        }

        const container = buttonContainerRef.current;
        container.innerHTML = '';
        const targetWidth = Math.min(360, Math.max(240, container.offsetWidth || 320));

        window.google.accounts.id.renderButton(container, {
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width: targetWidth,
        });

        setReady(true);
      })
      .catch(() => {
        // Silently skip rendering Google button if script cannot be loaded
      });

    return () => {
      cancelled = true;
      const idx = callbackStack.lastIndexOf(handleCredential);
      if (idx !== -1) callbackStack.splice(idx, 1);
    };
  }, [clientId, loginWithGoogle, text]);

  if (!clientId) {
    return null;
  }

  return (
    <div className="space-y-3">
      {showDivider && (
        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-brand-border" />
          <span className="flex-shrink mx-3 text-[10px] font-semibold uppercase tracking-widest text-brand-muted">
            or
          </span>
          <div className="flex-grow border-t border-brand-border" />
        </div>
      )}
      <div
        ref={buttonContainerRef}
        className={`w-full flex justify-center min-h-[40px] ${ready ? 'opacity-100' : 'opacity-70'}`}
      />
    </div>
  );
}
