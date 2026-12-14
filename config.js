// ===== ÇAYXANA AYARLARI =====
// 1) Firebase Console → Project settings → Your apps → Web app → "firebaseConfig" obyektini bura yapışdır.
export const firebaseConfig = {
  apiKey: "AIzaSyCMOAV7g6hHKUoYfTBrn-YgrgQ2uPRFmeM",
  authDomain: "cayxana-50e94.firebaseapp.com",
  databaseURL: "https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "cayxana-50e94",
  storageBucket: "cayxana-50e94.firebasestorage.app",
  messagingSenderId: "650573407531",
  appId: "1:650573407531:web:cf9a3ecbacc1e8c167116e"
};

// 2) YouTube Data API v3 açarı (Meyxanada mahnı axtarışı üçün).
//    Boş qalsa, axtarış işləməz, amma YouTube linki yapışdırmaq işləyir.
export const YOUTUBE_API_KEY = "AIzaSyC1w3ZAtI_XfM0mtGfIZfdC9JqmJ7QVV4A";

// 3) Söyüş filtri: bu sözlər mesajlarda *** ilə əvəz olunur (kiçik hərflə yaz).
export const BAD_WORDS = ["söyüş1", "söyüş2"];
