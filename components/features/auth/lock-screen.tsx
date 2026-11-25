// components/features/auth/lock-screen.tsx
import { useTheme } from '@/context/ThemeContext';
import { useAuth, useLogout } from '@/hooks/useAuth';
import { useBiometricType } from '@/hooks/useBiometricType';
import { useVerifyPasscode } from '@/hooks/usePasscode';
import { useSecurityVerification } from '@/hooks/useSecurityVerification';
import {
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  LogOut,
  ScanFace,
  ShieldCheck,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface LockScreenProps {
  onUnlock: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
  const { user } = useAuth();
  const logoutMutation = useLogout();
  const { colors, isDark } = useTheme();
  const { label: biometricLabel } = useBiometricType();
  const verifyPasscode = useVerifyPasscode();

  // Mode state: 'biometric' | 'passcode'
  const [activeMode, setActiveMode] = useState<'biometric' | 'passcode'>('biometric');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isVerifyingPasscode, setIsVerifyingPasscode] = useState(false);
  const [canUseBiometrics, setCanUseBiometrics] = useState(true);
  const passcodeRef = useRef<TextInput>(null);
  const passcodeSubmitInFlight = useRef(false);
  const hasAttemptedInitialBiometric = useRef(false);
  const PASSCODE_LENGTH = 6;

  const {
    startVerification,
    isVerifying,
    verificationError,
    setVerificationError,
  } = useSecurityVerification();

  const openPasscode = useCallback(() => {
    setActiveMode('passcode');
    setVerificationError(null);
  }, [setVerificationError]);

  // Focus only after the passcode input has mounted. Focusing from the
  // button handler can race the conditional render and force a second tap.
  useEffect(() => {
    if (activeMode !== 'passcode') return;

    const focusTimer = setTimeout(() => passcodeRef.current?.focus(), 150);
    return () => clearTimeout(focusTimer);
  }, [activeMode]);

  const handleLogout = useCallback(() => {
    // Remove the overlay immediately. Otherwise the auth state can be cleared
    // while the soft-lock screen remains mounted above the login screen.
    onUnlock();
    logoutMutation.mutate();
  }, [logoutMutation, onUnlock]);

  const handleTriggerBiometric = useCallback(async () => {
    setActiveMode('biometric');
    setVerificationError(null);
    const res = await startVerification();
    if (!res.success) {
      if (res.error === 'Biometric not available. Please use PIN.') {
        setCanUseBiometrics(false);
        openPasscode();
      }
      return;
    }

    if (res.pin) {
      try {
        await verifyPasscode.mutateAsync({ passcode: res.pin, intent: 'unlock' });
      } catch {
        // Local device biometric verification is sufficient to unlock the app.
      }
    }
    onUnlock();
  }, [onUnlock, openPasscode, setVerificationError, startVerification, verifyPasscode]);

  useEffect(() => {
    if (hasAttemptedInitialBiometric.current) return;

    hasAttemptedInitialBiometric.current = true;
    void handleTriggerBiometric();
  }, [handleTriggerBiometric]);

  // Passcode submission handler
  const handlePasscodeSubmit = useCallback(async (candidate = passcode) => {
    if (candidate.length !== PASSCODE_LENGTH || passcodeSubmitInFlight.current) return;

    passcodeSubmitInFlight.current = true;
    setIsVerifyingPasscode(true);
    setVerificationError(null);

    try {
      await verifyPasscode.mutateAsync({ passcode: candidate, intent: 'unlock' });
      onUnlock();
    } catch (error) {
      setVerificationError('Invalid passcode. Please try again.');
      setPasscode('');
    } finally {
      passcodeSubmitInFlight.current = false;
      setIsVerifyingPasscode(false);
    }
  }, [onUnlock, passcode, setVerificationError, verifyPasscode]);

  // Submit as soon as the sixth digit is received; the user should not need
  // to press a second button after entering a complete passcode.
  useEffect(() => {
    if (activeMode !== 'passcode' || passcode.length !== PASSCODE_LENGTH) return;
    void handlePasscodeSubmit(passcode);
  }, [activeMode, handlePasscodeSubmit, passcode]);

  const digitsArray = Array.from({ length: PASSCODE_LENGTH });

  const renderBiometricIcon = (size = 44) => {
    if (biometricLabel === 'Face ID') {
      return <ScanFace size={size} color={colors.primary} />;
    }
    return <Fingerprint size={size} color={colors.primary} />;
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, zIndex: 99999 }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexOne}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header Brand Bar */}
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <View style={[styles.brandDot, { backgroundColor: colors.primary }]} />
              <Text style={[styles.brandTitle, { color: colors.foreground }]}>
                Safzan Data Security
              </Text>
            </View>

            <Pressable
              onPress={handleLogout}
              disabled={logoutMutation.isPending}
              style={({ pressed }) => [
                styles.logoutButton,
                { opacity: pressed || logoutMutation.isPending ? 0.7 : 1 },
              ]}
            >
              <LogOut size={16} color={colors.mutedForeground} />
              <Text style={[styles.logoutText, { color: colors.mutedForeground }]}>
                Switch User
              </Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {/* Center Main Card */}
            <View style={styles.centerContainer}>
              {/* User Avatar & Lock Badge */}
              <View style={styles.avatarWrapper}>
                <View
                  style={[
                    styles.avatarRing,
                    {
                      backgroundColor: isDark
                        ? 'rgba(39, 84, 48, 0.15)'
                        : 'rgba(39, 84, 48, 0.08)',
                      borderColor: isDark
                        ? 'rgba(39, 84, 48, 0.35)'
                        : 'rgba(39, 84, 48, 0.2)',
                    },
                  ]}
                >
                  <Lock size={36} color={colors.primary} />
                </View>
              </View>

              {/* Greeting Header */}
              <Text style={[styles.userName, { color: colors.foreground }]}>
                {user?.fullName || 'Welcome Back'}
              </Text>
              <Text style={[styles.userEmail, { color: colors.mutedForeground }]}>
                {user?.email || 'App Locked'}
              </Text>

              {/* Mode Switcher Segment */}
              <View
                style={[
                  styles.segmentContainer,
                  {
                    backgroundColor: isDark
                      ? 'rgba(20, 40, 25, 0.8)'
                      : 'rgba(241, 245, 249, 0.9)',
                    borderColor: colors.border,
                  },
                ]}
              >
                <Pressable
                  onPress={handleTriggerBiometric}
                  style={[
                    styles.segmentTab,
                    activeMode === 'biometric' && [
                      styles.segmentTabActive,
                      { backgroundColor: colors.card, shadowColor: colors.foreground },
                    ],
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color:
                          activeMode === 'biometric'
                            ? colors.foreground
                            : colors.mutedForeground,
                        fontWeight: activeMode === 'biometric' ? '700' : '500',
                      },
                    ]}
                  >
                    {biometricLabel}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={openPasscode}
                  style={[
                    styles.segmentTab,
                    activeMode === 'passcode' && [
                      styles.segmentTabActive,
                      { backgroundColor: colors.card, shadowColor: colors.foreground },
                    ],
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color:
                          activeMode === 'passcode'
                            ? colors.foreground
                            : colors.mutedForeground,
                        fontWeight: activeMode === 'passcode' ? '700' : '500',
                      },
                    ]}
                  >
                    Passcode
                  </Text>
                </Pressable>
              </View>

              {/* Error Notification Banner */}
              {verificationError ? (
                <View
                  style={[
                    styles.errorBanner,
                    {
                      backgroundColor: isDark
                        ? 'rgba(127, 29, 29, 0.25)'
                        : 'rgba(220, 38, 38, 0.08)',
                      borderColor: colors.destructive,
                    },
                  ]}
                >
                  <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
                    {verificationError}
                  </Text>
                </View>
              ) : null}

              {/* Mode 1: Biometric Authentication Screen */}
              {activeMode === 'biometric' && (
                <View style={styles.modeSection}>
                  <Pressable
                    onPress={handleTriggerBiometric}
                    style={({ pressed }) => [
                      styles.biometricCircle,
                      {
                        backgroundColor: isDark
                          ? 'rgba(39, 84, 48, 0.15)'
                          : 'rgba(39, 84, 48, 0.08)',
                        borderColor: colors.primary,
                        transform: [{ scale: pressed ? 0.97 : 1 }],
                      },
                    ]}
                  >
                    {isVerifying ? (
                      <ActivityIndicator size="large" color={colors.primary} />
                    ) : (
                      renderBiometricIcon(48)
                    )}
                  </Pressable>

                  <Text style={[styles.biometricPrompt, { color: colors.foreground }]}>
                    {isVerifying
                      ? `Verifying ${biometricLabel}...`
                      : `Tap icon to unlock with ${biometricLabel}`}
                  </Text>

                  {/* Switch to Passcode Text Link */}
                  <Pressable
                    onPress={openPasscode}
                    style={({ pressed }) => [
                      styles.textLink,
                      { opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Text style={[styles.textLinkTitle, { color: colors.primary }]}>
                      Or Use 6-Digit Passcode
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Mode 2: 6-Digit Passcode Screen */}
              {activeMode === 'passcode' && (
                <View style={styles.modeSection}>
                  {/* 6 Digit Box Display & Hidden Overlay Input */}
                  <Pressable
                    onPress={() => passcodeRef.current?.focus()}
                    style={styles.pinContainer}
                  >
                    <View style={styles.boxesRow}>
                      {digitsArray.map((_, idx) => {
                        const char = passcode[idx];
                        const isFocused = passcode.length === idx;

                        return (
                          <View
                            key={idx}
                            style={[
                              styles.digitBox,
                              {
                                backgroundColor: colors.inputBackground,
                                borderColor: isFocused
                                  ? colors.primary
                                  : char
                                  ? colors.primary
                                  : colors.border,
                              },
                              isFocused && [
                                styles.digitBoxFocused,
                                {
                                  backgroundColor: isDark
                                    ? 'rgba(39, 84, 48, 0.1)'
                                    : 'rgba(39, 84, 48, 0.04)',
                                  shadowColor: colors.primary,
                                },
                              ],
                            ]}
                          >
                            {char ? (
                              showPasscode ? (
                                <Text style={[styles.digitText, { color: colors.foreground }]}>
                                  {char}
                                </Text>
                              ) : (
                                <View
                                  style={[
                                    styles.secureDot,
                                    { backgroundColor: colors.foreground },
                                  ]}
                                />
                              )
                            ) : null}
                          </View>
                        );
                      })}
                    </View>

                    {/* Hidden TextInput overlay spanning full box area */}
                    <TextInput
                      ref={passcodeRef}
                      style={styles.hiddenInput}
                      keyboardType="number-pad"
                      maxLength={PASSCODE_LENGTH}
                      value={passcode}
                      onChangeText={(text) => {
                        const cleaned = text.replace(/[^0-9]/g, '');
                        setPasscode(cleaned);
                        setVerificationError(null);
                      }}
                      editable={!isVerifyingPasscode}
                      autoFocus
                      caretHidden={true}
                      selectionColor="transparent"
                      onSubmitEditing={() => void handlePasscodeSubmit()}
                      returnKeyType="done"
                    />
                  </Pressable>

                  {/* Show/Hide Passcode Toggle */}
                  <View style={styles.toggleRow}>
                    <Pressable
                      onPress={() => setShowPasscode(!showPasscode)}
                      style={({ pressed }) => [
                        styles.toggleButton,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      {showPasscode ? (
                        <EyeOff size={15} color={colors.mutedForeground} />
                      ) : (
                        <Eye size={15} color={colors.mutedForeground} />
                      )}
                      <Text
                        style={[styles.toggleText, { color: colors.mutedForeground }]}
                      >
                        {showPasscode ? 'Hide Code' : 'Show Code'}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Unlock Passcode Button */}
                  <Pressable
                    onPress={() => void handlePasscodeSubmit()}
                    disabled={passcode.length !== PASSCODE_LENGTH || isVerifyingPasscode}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      {
                        backgroundColor:
                          passcode.length === PASSCODE_LENGTH
                            ? colors.primary
                            : colors.muted,
                        opacity: isVerifyingPasscode ? 0.7 : 1,
                        transform: [
                          { scale: pressed && passcode.length === PASSCODE_LENGTH ? 0.96 : 1 },
                        ],
                      },
                    ]}
                  >
                    {isVerifyingPasscode ? (
                      <ActivityIndicator color={colors.primaryForeground} size="small" />
                    ) : (
                      <>
                        <Text
                          style={[
                            styles.primaryButtonText,
                            {
                              color:
                                passcode.length === PASSCODE_LENGTH
                                  ? colors.primaryForeground
                                  : colors.mutedForeground,
                            },
                          ]}
                        >
                          Unlock App
                        </Text>
                        <ShieldCheck
                          size={18}
                          color={
                            passcode.length === PASSCODE_LENGTH
                              ? colors.primaryForeground
                              : colors.mutedForeground
                          }
                        />
                      </>
                    )}
                  </Pressable>

                  {/* Return to Biometric Button */}
                  {canUseBiometrics && (
                    <Pressable
                      onPress={handleTriggerBiometric}
                      style={({ pressed }) => [
                        styles.textLink,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Text style={[styles.textLinkTitle, { color: colors.primary }]}>
                        Unlock with {biometricLabel} Instead
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 24,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 32,
    paddingTop: 24,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  brandTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '600',
  },
  centerContainer: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
  },
  avatarWrapper: {
    marginBottom: 16,
  },
  avatarRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  userEmail: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    width: '100%',
    marginBottom: 24,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTabActive: {
    elevation: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  segmentText: {
    fontSize: 14,
  },
  errorBanner: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    alignItems: 'center',
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  modeSection: {
    width: '100%',
    alignItems: 'center',
  },
  biometricCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  biometricPrompt: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 28,
  },
  primaryButton: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  textLink: {
    paddingVertical: 8,
  },
  textLinkTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  pinContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  boxesRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    width: '100%',
  },
  digitBox: {
    width: 46,
    height: 54,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  digitBoxFocused: {
    borderWidth: 2,
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  digitText: {
    fontSize: 22,
    fontWeight: '700',
  },
  secureDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    color: 'transparent',
  },
  toggleRow: {
    marginBottom: 20,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
