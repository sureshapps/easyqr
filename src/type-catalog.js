import { icon } from '@fortawesome/fontawesome-svg-core';
import {
  faAddressCard, faArrowRight, faAt, faBarcode, faCalendarDays, faCirclePlay, faClipboardCheck,
  faCreditCard, faFile, faFileExcel, faFileImage, faFilePdf, faFilePowerpoint, faFileWord,
  faGlobe, faImage, faList, faLocationDot, faMessage, faMusic, faPhone,
  faQrcode, faRupeeSign, faSquare, faStar, faStore, faTicket, faUsers, faWifi,
} from '@fortawesome/free-solid-svg-icons';
import {
  faAmazon, faBitcoin, faDiscord, faEtsy, faFacebook, faGooglePlay, faInstagram, faLine,
  faLinkedin, faPaypal, faPix, faReddit, faSnapchat, faSoundcloud, faSpotify, faTelegram,
  faTiktok, faVenmo, faWeixin, faWhatsapp, faXTwitter, faYoutube,
} from '@fortawesome/free-brands-svg-icons';

const symbols = {
  website: faGlobe, app: faGooglePlay, text: faList, whatsapp: faWhatsapp, location: faLocationDot,
  wifi: faWifi, audio: faMusic, contact: faAddressCard, email: faAt, phone: faPhone,
  sms: faMessage, event: faCalendarDays, pdf: faFilePdf, image: faImage, video: faCirclePlay,
  social: faUsers, payment: faCreditCard, file: faFile, form: faClipboardCheck, menu: faList,
  youtube: faYoutube, instagram: faInstagram, facebook: faFacebook, telegram: faTelegram,
  booking: faCalendarDays, pptx: faFilePowerpoint, smart: faQrcode, links: faList, tiktok: faTiktok,
  pcr: faFile, twitter: faXTwitter, snapchat: faSnapchat, spotify: faSpotify, googledoc: faFileWord,
  review: faStar, sheets: faFileExcel, logo: faImage, office: faFileWord, shaped: faSquare,
  paypal: faPaypal, etsy: faEtsy, png: faFileImage, linkedin: faLinkedin, crypto: faBitcoin,
  ticket: faTicket, reddit: faReddit, excel: faFileExcel, venmo: faVenmo, amazon: faAmazon,
  product: faBarcode, upi: faRupeeSign, attendance: faUsers, wechat: faWeixin, line: faLine,
  kakaotalk: faMessage, discord: faDiscord, revolut: faCreditCard, soundcloud: faSoundcloud,
  pix: faPix, multipayment: faCreditCard, coupon: faTicket, onlinebooking: faStore,
};

const brandColors = {
  whatsapp: '#087d4c', youtube: '#e11922', instagram: '#b42a76',
  facebook: '#1856b7', telegram: '#087399', linkedin: '#0a6598', spotify: '#087747',
};

export const firstTypes = ['website', 'app', 'text', 'whatsapp', 'location', 'wifi', 'audio', 'contact'];

export const linkedTypes = {
  youtube: ['YouTube', 'YouTube video or channel link'],
  instagram: ['Instagram', 'Instagram profile or post link'],
  facebook: ['Facebook', 'Facebook page or post link'],
  telegram: ['Telegram', 'Telegram profile, group, or channel link'],
  booking: ['Booking', 'Reservation page link'],
  pptx: ['PPTX', 'Shareable PowerPoint presentation link'],
  smart: ['Smart link', 'Existing redirect or smart-link URL'],
  links: ['List of links', 'Published link page URL'],
  tiktok: ['TikTok', 'TikTok profile or video link'],
  pcr: ['PCR report', 'Shareable PCR report link', 'Use a link you’re authorized to share. Anyone who scans the code can open the link.'],
  twitter: ['X (Twitter)', 'X profile or post link'],
  snapchat: ['Snapchat', 'Snapchat profile or story link'],
  spotify: ['Spotify', 'Spotify track, playlist, or artist link'],
  googledoc: ['Google Docs', 'Shareable Google Docs link'],
  review: ['Google Review', 'Google Business Profile review link'],
  sheets: ['Google Sheets', 'Shareable Google Sheets link'],
  office: ['Office 365', 'Shareable Microsoft 365 link'],
  paypal: ['PayPal', 'PayPal payment link'],
  etsy: ['Etsy', 'Etsy shop or listing link'],
  png: ['PNG', 'Shareable PNG image link'],
  linkedin: ['LinkedIn', 'LinkedIn profile or post link'],
  crypto: ['Crypto payment', 'HTTPS payment link from your provider'],
  ticket: ['Ticket', 'Event ticket or ticketing page link'],
  reddit: ['Reddit', 'Reddit post or community link'],
  excel: ['Excel', 'Shareable Excel workbook link'],
  venmo: ['Venmo', 'Venmo profile or payment link'],
  amazon: ['Amazon', 'Amazon listing or store link'],
  product: ['Product', 'Product page link'],
  attendance: ['Attendance', 'Attendance form or check-in page link'],
  wechat: ['WeChat', 'Shareable WeChat page link'],
  line: ['LINE', 'LINE profile or group link'],
  kakaotalk: ['KakaoTalk', 'KakaoTalk invite link'],
  discord: ['Discord', 'Discord invite or channel link'],
  revolut: ['Revolut', 'Revolut payment link'],
  soundcloud: ['SoundCloud', 'SoundCloud track or profile link'],
  pix: ['PIX', 'Shareable PIX payment page link'],
  multipayment: ['Multi-payment', 'Payment page with multiple payment options'],
  coupon: ['Coupon', 'Online coupon or redemption page link'],
  onlinebooking: ['Online booking', 'Online booking page link'],
};

export function typeTile(key, label) {
  const color = brandColors[key];
  return `<span class="type-symbol"${color ? ` style="--brand-color:${color}"` : ''}>${icon(symbols[key]).html.join('')}</span>
    <span class="type-label">${label}</span>
    <span class="type-arrow">${icon(faArrowRight).html.join('')}</span>`;
}
