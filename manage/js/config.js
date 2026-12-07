/* On the Farm Management settings. ENDPOINT = the order system's Apps Script web app (/exec), the same one the website uses.
 * The device token is never in this file: each phone or iPad gets its own when it is paired from the Sheet. */
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const CONFIG = {
  ENDPOINT: local ? '/mock-exec' : 'https://script.google.com/macros/s/AKfycbweBmyl4vydmlmGHfbzm4Ky9rUS5EpZvzoVZ-cvX0xCk2qRLjzYHw6FXiofTh55xmkt/exec',
  REFRESH_SECONDS: 60,
  ROTATE_DAYS: 30,
  TIMEZONE: 'America/Edmonton',
  SITE: 'https://www.sydneyonthefarm.ca/'
};
