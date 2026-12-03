// Carga única das UBSs no Firestore.
// Uso (PowerShell, na raiz do projeto):
//   $env:SEED_EMAIL="seu-admin@email.com"; $env:SEED_SENHA="sua-senha"
//   node --env-file=.env scripts/seed-ubs.mjs
// Só cria as UBSs que ainda não existem; nunca sobrescreve.
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, getDocs, getFirestore, writeBatch } from 'firebase/firestore';

const { SEED_EMAIL, SEED_SENHA } = process.env;
if (!SEED_EMAIL || !SEED_SENHA) {
  console.error('Defina SEED_EMAIL e SEED_SENHA (usuário com perfil admin).');
  process.exit(1);
}

const seed = JSON.parse(readFileSync(new URL('./ubs-seed.json', import.meta.url), 'utf-8'));
const app = initializeApp({
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
});
const db = getFirestore(app);

try {
  await signInWithEmailAndPassword(getAuth(app), SEED_EMAIL, SEED_SENHA);
  const existentes = new Set((await getDocs(collection(db, 'ubs'))).docs.map((d) => d.id));
  const novas = seed.filter((u) => !existentes.has(u.id));
  for (let i = 0; i < novas.length; i += 400) {
    const batch = writeBatch(db);
    novas.slice(i, i + 400).forEach(({ id, ...dados }) => batch.set(doc(db, 'ubs', id), dados));
    await batch.commit();
  }
  console.log(`OK: ${novas.length} UBSs criadas, ${seed.length - novas.length} já existiam.`);
  process.exit(0);
} catch (e) {
  console.error('Falhou:', e.code ?? e.message);
  process.exit(1);
}
