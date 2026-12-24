import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'

/** What Android's built-in web view lacks. Written in Java in android/app/src/main/java. */
interface Phone { say(o: { text: string }): Promise<void>; hush(): Promise<void>; share(o: { text: string }): Promise<void>; awake(o: { on: boolean }): Promise<void> }

/** Running as an installed phone app rather than a web page. */
export const NATIVE = Capacitor.isNativePlatform()
/** Only on Android. iPhones offer speech, sharing and a screen lock to web pages, so they need no help. */
export const native = Capacitor.getPlatform() === 'android' ? registerPlugin<Phone>('Phone') : null

/** Every screen is dark from edge to edge, so the clock and the home bar are white. */
export const dressBars = () => {
  if (!NATIVE) return
  for (const bar of [SystemBarType.StatusBar, SystemBarType.NavigationBar]) SystemBars.setStyle({ bar, style: SystemBarsStyle.Dark }).catch(() => {})
}
