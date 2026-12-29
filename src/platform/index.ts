import { Capacitor } from '@capacitor/core';
import { nativePlatform } from './native.ts';
import type { Platform } from './platform.ts';
import { webPlatform } from './web.ts';

export const platform: Platform = Capacitor.isNativePlatform() ? nativePlatform : webPlatform;
export type { PermissionState, Platform, ScheduledReminder } from './platform.ts';
