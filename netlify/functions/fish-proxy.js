/**
 * @fileoverview Netlify serverless CORS proxy for the external Marc Conrad Fish Game API.
 * @references
 *  - External API: Marc Conrad Fish Game API (https://marcconrad.com/uob/fish/api.php).
 *  - AI Assistance (Gemini): Serverless handler with 4s AbortController timeout and offline fallback response.
 *  - By Me: Configured Netlify deployment redirect (/api/fish -> /.netlify/functions/fish-proxy) and syntax-checked.
 */
const FISH_API_URL = 'https://marcconrad.com/uob/fish/api.php';

exports.handler = async function handler() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(FISH_API_URL, {
      method: 'GET',
      headers: { 'User-Agent': 'AngryMermaids/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status}`);
    }

    const body = await response.text();
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
      body,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        question: 'https://www.sanfoh.com/uob/fish/data/ch_784ebe_233066_006x006.png',
        fish: 6,
        chest: 6,
        isFallback: true,
      }),
    };
  }
};
