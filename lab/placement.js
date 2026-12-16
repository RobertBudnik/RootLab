'use strict';
// The Fundamentals test: passing it opens the paths that need the Fundamentals, without doing 80% of the tasks. The first answer is the correct one.
const QUESTIONS = [
  { pl: ['Które polecenie pokaże też ukryte pliki w katalogu?', 'ls -la', 'cd -a', 'cat -l', 'pwd -a'],
    en: ['Which command also shows hidden files in a directory?', 'ls -la', 'cd -a', 'cat -l', 'pwd -a'] },
  { pl: ['Ile adresów mieści sieć /24?', '256', '24', '65 536', '8'],
    en: ['How many addresses does a /24 network hold?', '256', '24', '65,536', '8'] },
  { pl: ['Na jakim porcie domyślnie działa SSH?', '22', '21', '80', '443'],
    en: ['Which port does SSH use by default?', '22', '21', '80', '443'] },
  { pl: ['Do czego służy grep?', 'Szuka tekstu w plikach', 'Zmienia uprawnienia', 'Łączy się z portem', 'Liczy pliki w katalogu'],
    en: ['What is grep for?', 'Searching text in files', 'Changing permissions', 'Connecting to a port', 'Counting files in a directory'] },
  { pl: ['Base64 to:', 'Kodowanie', 'Szyfrowanie', 'Funkcja skrótu (hash)', 'Kompresja'],
    en: ['Base64 is:', 'Encoding', 'Encryption', 'A hash function', 'Compression'] },
  { pl: ['Jaki kod HTTP oznacza „nie znaleziono”?', '404', '200', '301', '500'],
    en: ['Which HTTP code means “not found”?', '404', '200', '301', '500'] },
  { pl: ['Która usługa wysyła hasło jawnym tekstem?', 'Telnet', 'SSH', 'HTTPS', 'SFTP'],
    en: ['Which service sends the password in plain text?', 'Telnet', 'SSH', 'HTTPS', 'SFTP'] },
  { pl: ['Co da się zrobić z hashem MD5 hasła?', 'Zgadywać hasła i porównywać hashe', 'Zdekodować jak base64', 'Odszyfrować kluczem', 'Rozpakować'],
    en: ['What can you do with the MD5 hash of a password?', 'Guess passwords and compare hashes', 'Decode it like base64', 'Decrypt it with a key', 'Unpack it'] },
];
const PASS = 7;

// Questions with shuffled answers; the window is not told which one is correct.
function questions(lang) {
  return QUESTIONS.map((q, i) => {
    const [text, ...options] = q[lang] || q.pl;
    return { i, text, options: options.map((o) => o).sort(() => Math.random() - 0.5) };
  });
}

// answers: { question index: text of the chosen answer }
function grade(answers, lang) {
  const score = QUESTIONS.filter((q, i) => (q[lang] || q.pl)[1] === answers?.[i]).length;
  return { score, total: QUESTIONS.length, passed: score >= PASS, pass: PASS };
}

module.exports = { questions, grade, PASS };
