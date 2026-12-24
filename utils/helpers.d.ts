/**
 * For each of the following browser checking functions, we have a match with a
 * confidence of "Full" if both the feature detection check and user agent check
 * come back true. If only one of them comes back true, we have a match with a confidence
 * of "Partial". If neither are true, match is false and our confidence is "None".
 */
/**
 * Performs feature detection and a UA check to determine if user is using Oculus Browser.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
export function checkOculusBrowser(): {
    match: boolean;
    confidence: string;
};
/**
 * Performs feature detection and a UA check to determine if user is using Wolvic.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
export function checkWolvicBrowser(): {
    match: boolean;
    confidence: string;
};
/**
 * Performs feature detection and a UA check to determine if user is using Pico's browser.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
export function checkPicoBrowser(): Promise<{
    match: boolean;
    confidence: string;
}>;
/**
 * Performs feature detection and a UA check to determine if user is using a browser on their desktop.
 * @returns an object indicating whether there is a match and the associated confidence level.
 */
export function checkDesktopBrowser(): {
    match: boolean;
    confidence: string;
};
export function checkUserPlatform(): Promise<{
    platform: string;
    confidence: string;
}>;
export function openURL(url: any): void;
/**
 * Leaves XR and opens a URL, once the browser will allow it to open a tab.
 * @returns false if there is no URL or a click is already under way, in which case it shouldn't be counted
 */
export function openURLFromXR(url: string, session: any, exitXR?: () => Promise<unknown> | void): boolean;
export function urlContainsUTMParams(url: any): boolean;
export function appendUTMParams(url: any, adUnitId: any): string;
/**
 * Marks an ad's texture as sRGB, so three.js r152 and later show its real colors
 * @returns the same texture
 */
export function markAsSRGB(texture: any): any;
export function visibilityCheck(bbMin: number[], bbMax: number[], cameraProjMatrix: number[], cameraWorldMatrix: number[]): boolean;
