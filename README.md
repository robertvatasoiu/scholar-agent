# 🎓 ScholarAgent v3.0 — Semantic Search & RAG on Academic Abstracts

**ScholarAgent** este o platformă modernă, modularizată (Backend FastAPI + Frontend Responsive + Docker) dedicată cercetării academice de înaltă precizie. Aplicația oferă căutare semantică vectorială peste abstracte, recuperare automată a abstractelor pentru lucrări cu barieră de plată (**IEEE Xplore, Elsevier ScienceDirect, Springer Nature**), verificare live a accesului liber prin **Unpaywall**, acces instituțional direct prin **E-nformation (Anelis Plus)** și un motor interactiv de **RAG (Retrieval-Augmented Generation)** pe abstracte.

👉 **Live pe GitHub Pages (fără instalare):** **[https://robertvatasoiu.github.io/scholar-agent/](https://robertvatasoiu.github.io/scholar-agent/)**

---

## 🏛️ Arhitectura Sistemului

```mermaid
flowchart TD
    User(["Utilizator / Browser"]) <--> Frontend["Frontend SPA (Tailwind + Lucide + Markdown)<br/>Port: 8000 / GitHub Pages"]
    
    Frontend <--> API["Backend FastAPI (Asincron, REST & OpenAPI)<br/>Swagger UI: /docs"]
    
    subgraph "Core Backend Services"
        API --> SearchSvc["Paper Search Orchestrator<br/>(OpenAlex + Crossref + IEEE Xplore)"]
        API --> Waterfall["Abstract Recovery Waterfall<br/>(Europe PMC + Crossref + IEEE + Elsevier)"]
        API --> RAGEngine["Semantic RAG & Vector Engine<br/>(Dense Embeddings / Cosine Similarity)"]
    end
    
    subgraph "External Academic Infrastructure"
        SearchSvc --> OpenAlex[("OpenAlex API<br/>250M+ Works")]
        SearchSvc --> IEEE[("IEEE Xplore API<br/>Engineering & CS")]
        Waterfall --> EPMC[("Europe PMC<br/>Open Abstracts")]
        Waterfall --> Crossref[("Crossref<br/>Publisher Metadata")]
        Waterfall --> Elsevier[("Elsevier Scopus API<br/>ScienceDirect / Cell")]
        Waterfall --> Springer[("Springer Nature API<br/>Protocols & Journals")]
        API --> Unpaywall[("Unpaywall API<br/>Legal Free PDFs")]
    end
```

---

## ✨ Funcționalități Principale

### 1. Căutare Semantică & Reordonare Vectorială
* Spre deosebire de motoarele tradiționale ce caută doar potriviri exacte de cuvinte cheie, ScholarAgent vectorizează abstractele și calculează **similitudinea cosinus** față de intenția de cercetare a utilizatorului.
* Fiecare lucrare primește un indicator vizual: **Scor Relevanță Semantică (%)**.

### 2. RAG pe Abstracte (Question-Answering Interactiv)
* Poți pune întrebări specifice corpusului de lucrări găsite (ex: *„Ce benchmark-uri au fost folosite?”*, *„Care sunt limitările metodologiilor?”*).
* Motorul selectează cele mai relevante fragmente din abstracte (Top-K Vector Retrieval) și generează un răspuns fundamentat pe evidențe, cu **citări interactive `[1]`, `[2]`** ce evidențiază direct cardul lucrării.

### 3. Integrare IEEE Xplore, Elsevier & Marii Publisheri
* **IEEE Xplore REST API:** Căutare dedicată și recuperare oficială de abstracte pentru reviste și conferințe IEEE (DOI `10.1109/...`).
* **Elsevier ScienceDirect / Scopus API:** Extragere oficială de abstracte pentru publicații din Cell, Lancet sau reviste Elsevier (DOI `10.1016/...`).
* **Springer Nature API:** Interogare metadate și abstracte din portofoliul Springer.

### 4. Cascade de Recuperare Automată (Waterfall) pentru Paperuri Paywalled
Pentru orice articol unde abstractul lipsește din indexul inițial, backend-ul rulează automat o cascadă de interogare în background:
1. **Europe PMC REST API** (index deschis, milioane de abstracte disponibile public).
2. **Crossref REST API** (extragere din depuneri oficiale JATS XML ale editurilor).
3. **IEEE Xplore REST API** (dacă există cheie IEEE).
4. **Elsevier Scopus API** (dacă există cheie Elsevier).
5. **Semantic Scholar Academic Graph API**.

### 5. Detectare Open Access & Verificare Unpaywall Live
* Identifică instant dacă un articol poate fi descărcat gratuit (arXiv, PubMed Central, repository universitar).
* În fereastra de detalii a fiecărui articol, interoghează live **API-ul Unpaywall** pentru a afișa statusul real OA și a oferi butonul **PDF Gratuit** dacă există o copie legală gratuită.

### 6. Interfață Modernă (Filtrare pe Ani, Light / Dark Mode, Paginare & BibTeX)
* **Filtrare pe interval de ani (`De la` – `Până la` + preset-uri `Ultimii 2 ani` / `Ultimii 5 ani`):** funcționează atât în modul **Client Direct** (OpenAlex), cât și în **Backend FastAPI** (OpenAlex, IEEE Xplore și Crossref), inclusiv pe paginarea *Încarcă încă*.
* **Temă Dark / Light** comutabilă din header (salvată automat în `localStorage`).
* **Resetare rapidă a căutării:** click pe logo-ul **ScholarAgent** din header sau pe butonul **`×`** din bara de căutare șterge căutarea curentă și revine la pagina inițială.
* **Limită configurabilă (`25 / 50 / 100`) & paginare (`Încarcă încă ...`)**, filtre (*Toate / Doar Open Access / Paywalled*), sortare (*Relevanță semantică / Citări / Cele mai recente*) și **export BibTeX** individual sau complet (`.bib`).

---

## 🔐 Acces rapid la articole Paywalled prin E-nformation (Anelis Plus)

ScholarAgent integrează rutare directă pe paginile articolelor prin portalul **E-nformation** (`z.e-nformation.ro`), folosind formatul canonic permanent:

```text
https://z.e-nformation.ro/<CodInstituție>?action=source&sourceID=<ID>&url=<URL_ARTICOL>
```

### Ghid pentru utilizatori noi (inclus și în meniul „Ghid” din aplicație)
1. **Loghează-te o dată pe E-nformation:** Deschide [e-nformation.ro/profil-acces/](https://www.e-nformation.ro/profil-acces/) în **același browser** și conectează-te în contul tău instituțional.
2. **Apasă „Via E-nformation (<Editură>)” pe orice articol Paywalled:** Butonul te duce direct pe pagina articolului autentificat (cu acces instituțional la full-text și PDF).
3. **Ești de la altă universitate decât UPB (`PoliBuc`)?** Deschide o resursă din *Profil Instituțional* pe `e-nformation.ro`, copiază codul universității care apare după `z.e-nformation.ro/` (implicit `PoliBuc`) și trece-l în aplicație la **Setări → Cod instituție**.

> **Confidențialitate:** ScholarAgent nu îți cere și nu salvează parola. Autentificarea are loc exclusiv pe site-ul oficial `e-nformation.ro`, iar toate setările (cod instituție, temă, chei API opționale) rămân strict în `localStorage` în browserul tău.

### Cele 19 platforme Anelis Plus suportate nativ
`IEEE Xplore` (`IEEE_IEL_AnelisPlus`) • `ScienceDirect / Elsevier` (`ScienceDirectEbooks_AnelisPlus`) • `SpringerLink` (`SpringerLink_AnelisPlus`) • `Wiley` (`WileyJournals_AnelisPlus`) • `Nature` (`Nature_AnelisPlus`) • `Taylor & Francis` (`TandFJournals_AnelisPlus`) • `SAGE Journals` (`SageJournals_AnelisPlus`) • `ACS Publications` (`ACS_AnelisPlus`) • `AIP Publishing` (`AIP_AnelisPlus`) • `APS Journals` (`APS_AnelisPlus`) • `IOPscience` (`IOPJournals_AnelisPlus`) • `Royal Society of Chemistry` (`RSCJournals_AnelisPlus`) • `IET Journals` (`IETDL_AnelisPlus`) • `Emerald Insight` (`EmeraldeBooks_AnelisPlus`) • `De Gruyter` (`DeGruytereBooks_AnelisPlus`) • `CABI Digital Library` (`CabiDL_AnelisPlus`) • `ProQuest Central` (`PQCentral_AnelisPlus`) • `Scopus` (`Scopus_AnelisPlus`) • `Web of Science` (`ClarivateWoS_AnelisPlus`).

*(Fix **IEEE Xplore „Max challenge attempts exceeded”**: dacă IEEE afișează această eroare pe un subdomeniu nou `z.e-nformation.ro`, dă un refresh pe pagina IEEE, apoi lipește URL-ul `0d106...-y-https-ieeexplore-ieee-org.z.e-nformation.ro` în caseta dedicată din fereastra articolului sau în **Setări**. Toate articolele IEEE vor reutiliza aceeași sesiune și îți apare și butonul direct **PDF IEEE**. Opțional, în **Setări** poți adăuga și un prefix **EZProxy** personalizat pentru alte universități.)*

---

## 📂 Structura Repository-ului

```text
scholar-agent/
├── backend/                  # Backend FastAPI & RAG Engine
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py          # Punctul de intrare FastAPI & Rute API
│   │   ├── config.py        # Setări & variabile de mediu
│   │   ├── models/
│   │   │   └── schemas.py   # Modele Pydantic (Paper, SearchRequest, RAG)
│   │   └── services/
│   │       ├── paper_service.py      # Agregator OpenAlex, IEEE, Crossref
│   │       ├── abstract_waterfall.py # Recuperare automată abstracte paywalled
│   │       └── semantic_rag.py       # Vector embeddings & RAG Question Answering
│   ├── requirements.txt     # Dependențe Python (FastAPI, uvicorn, scikit-learn, httpx)
│   └── Dockerfile           # Imagine Docker containerizată Python 3.11
├── frontend/                 # Interfața SPA (Vanilla JS + Tailwind + Lucide)
│   ├── index.html           # Structură HTML & Drawer RAG QA
│   ├── app.js               # Conexiune Backend & Fallback Client-side
│   └── styles.css           # Stiluri personalizate, carduri și animații
├── docker-compose.yml        # Orchetrare container Docker
├── .dockerignore
├── .gitignore
├── .nojekyll
├── index.html                # Punct de intrare pentru GitHub Pages
├── app.js
├── styles.css
└── README.md                 # Documentație completă
```

---

## 🚀 Cum rulezi proiectul

### Opțiunea 1: Cu Docker Compose (Cea mai recomandată)

Totul este gata configurat (FastAPI + Servire Frontend + Vector Embeddings). Rulează o singură comandă:

```bash
docker compose up --build
```

Aplicația va fi accesibilă la:
* **Interfață Web:** [http://localhost:8000](http://localhost:8000)
* **Documentație Interactivă Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)
* **ReDoc:** [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

### Opțiunea 2: Rulare Locală cu Python (Fără Docker)

Dacă vrei să rulezi backend-ul direct în Python:

```bash
# 1. Intră în folderul backend
cd backend

# 2. Creează un mediu virtual (opțional, dar recomandat)
python3 -m venv venv
source venv/bin/activate   # Pe Windows: venv\Scripts\activate

# 3. Instalează dependențele
pip install -r requirements.txt

# 4. Pornește serverul FastAPI
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Deschide [http://localhost:8000](http://localhost:8000) în browser.

---

### Opțiunea 3: Live pe GitHub Pages (Fără instalare)

Aplicația este publicată și direct pe GitHub Pages:
👉 **[https://robertvatasoiu.github.io/scholar-agent/](https://robertvatasoiu.github.io/scholar-agent/)**

*Pe GitHub Pages, dacă nu ai un backend local pornit, aplicația intră automat în modul „Client Direct”, folosind API-urile publice OpenAlex, Crossref și Europe PMC direct din browser.*

---

## ⚙️ Configurare & Chei API (Opționale)

Poți crea un fișier `.env` în rădăcina proiectului sau poți adăuga cheile direct în interfață din meniul **Setări & API**:

| Variabilă de Mediu | Descriere | Necesară? | Unde o obții? |
| :--- | :--- | :--- | :--- |
| `OPENALEX_API_KEY` | Limită zilnică proprie pentru căutările OpenAlex (~1.000/zi, față de ~100/zi pe rețea fără cheie) | Recomandat | [openalex.org](https://openalex.org/settings/api-key) |
| `IEEE_API_KEY` | Căutare directă & abstracte IEEE Xplore | Opțional | [developer.ieee.org](https://developer.ieee.org/) |
| `ELSEVIER_API_KEY` | Abstracte oficiale din ScienceDirect / Scopus | Opțional | [dev.elsevier.com](https://dev.elsevier.com/) |
| `GEMINI_API_KEY` | Sinteză narativă generativă pentru RAG | Opțional | [Google AI Studio](https://aistudio.google.com/) |
| `POLITE_EMAIL` | Email pentru prioritate pe OpenAlex & Unpaywall | Recomandat | Email-ul tău |

### Cum obții cheia OpenAlex (gratuit)

1. Creează un cont pe [openalex.org](https://openalex.org) și confirmă adresa de email.
2. Intră în **Settings → API key** și apasă **Copy**.
3. În ScholarAgent, deschide **Setări & API**, lipește cheia în câmpul **OpenAlex API Key** și apasă **Salvează**.

Cheia se salvează doar în browserul tău. Nu o pune în cod și nu o urca pe GitHub.

---

## 📡 Endpoints API Backend

| Metodă | Endpoint | Descriere |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Status serviciu și verificare disponibilitate motor embeddings. |
| `POST` | `/api/search` | Căutare multi-sursă (IEEE, OpenAlex, Crossref) + reordonare semantică. |
| `POST` | `/api/rag/ask` | Interogare RAG pe abstractele găsite (extrage evidențe și citări). |
| `POST` | `/api/abstract/recover` | Declanșează manual cascada de recuperare a abstractului pentru un DOI. |
| `GET` | `/docs` | Interfața Swagger UI interactivă pentru testarea tuturor rutelor. |

---

## 📄 Licență
Construit pentru cercetare academică deschisă și acces eficient la literatura științifică.
