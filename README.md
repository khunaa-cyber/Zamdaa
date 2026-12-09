# Замдаа

Улаанбаатар хотод нэг зүгт явах хүмүүсийг холбож, замын зардлыг хуваалцуулдаг хамтран зорчих апп. Нэг кодоор iOS, Android, вэб дээр ажиллана.

Тогтвортой хөгжлийн дижитал хэрэгсэл хичээлийн төсөл (SDG 11, 12, 13).

> **Одоогийн төлөв: демо MVP.** Жолооч, зорчигч, захиалга, төлбөр бүгд зохиомол. Сервер, өгөгдлийн сан холбогдоогүй. Өгөгдөл төхөөрөмж хооронд дамжихгүй, апп хаахад устна.

## Гол зарчим

- **Такси биш, зардал хуваалцах.** Жолоочийн орлого машины зардлаас хэтрэхгүй (≤ 100%).
- **CO₂-ийг шударга тооцно.** Такси эсвэл хувийн машин орлосон аяллыг л хэмнэлтэд тооцож, тойруу замын ялгарлыг хасна. Үр дүн сөрөг гарвал сөргөөр нь харуулна.
- **Аюулгүй байдал.** Жолоочийн 5 шаттай баталгаажуулалт, суухад шалгах 4 оронтой PIN, SOS товч. Одоогоор демо хувилбартай.

## Юу хийж чаддаг вэ

**Зорчигч**

1. Эхлэх, очих газар, цагаа сонгоход зай, хугацаа, үнэ гарна.
2. Жолоочдын жагсаалтаас сонгоно. Эмэгтэй жолоочийг эхэнд харуулж болно.
3. Жолооч ирэх хугацаа, газрын зураг, PIN, SOS бүхий аяллын дэлгэцийг ашиглана.
4. Демо QPay эсвэл бэлнээр төлнө.
5. Баримтаа харж, CO₂ асуулгад хариулж, жолоочийг үнэлнэ.

**Жолооч**

1. Баталгаажуулалтын 5 алхмыг демо баримтаар дуусгана.
2. Онлайн болж, хурдан санал эсвэл давтагдах маршрут оруулна.
3. Ирсэн хүсэлтээс нэг буюу хэд хэдэн зорчигч сонгоно. Орлого, шатахууны нөхөлт урьдчилж харагдана.
4. Зогсоол бүрээр явж, PIN шалгана. Хүлээлтийн хугацаа болон ирээгүй зорчигчийг бүртгэнэ.
5. Долоо хоногийн орлого, шатахууны нөхөлт, CO₂, аяллын түүхээ харна.

## Ажиллуулах

Node.js 22.13+ (22.x) эсвэл 24.3+ (24.x) хэрэгтэй. Утсан дээр үзэх бол SDK 58 дэмждэг Expo Go суулгана.

```bash
git clone https://github.com/khunaa-cyber/Zamdaa.git
cd Zamdaa
npm install
npm start
```

Терминалд гарсан QR кодыг утсаараа уншуулна. Утас, компьютер хоёр өөр сүлжээнд байвал `npx expo start --tunnel` ашиглана.

| Команд | Үүрэг |
| :--- | :--- |
| `npm run web` | Вэб хөтчид нээх |
| `npm run ios` | iOS симуляторт нээх (macOS, Xcode) |
| `npm run android` | Android эмулятор эсвэл холбосон утсанд нээх |

### Вэб урьдчилан харах

Төслийн одоогийн Expo хувилбарыг вэбээр ажиллуулахад:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

`dev` команд нь Expo-ийн вэб хөгжүүлэлтийн серверийг асаана. Утасны хувилбарыг `npm start` командаар ажиллуулна.

### Google Maps (заавал биш)

Түлхүүргүй үед апп Улаанбаатарын 8 демо байршил, ойролцоо зайгаар ажиллана. Бодит хайлт, замын зай хэрэгтэй бол `cp .env.example .env` командаар `.env` файл үүсгээд түлхүүрээ оруулна:

```dotenv
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=

# Заавал биш: вэб газрын зургийн загвар
EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID=

# Зөвхөн өөрийн native build хийхэд
GOOGLE_MAPS_NATIVE_API_KEY=
```

Дараа нь `npx expo start --clear` командаар дахин асаана. `EXPO_PUBLIC_` угтвартай утга аппын кодод ил ордог тул түлхүүрийн эрх, квотыг заавал хязгаарлаарай. Идэвхжүүлэх API болон бусад тохиргоог [docs/MAPS.md](docs/MAPS.md)-ээс үзнэ үү.

`.env.example` дахь Supabase, OSRM хувьсагчид дараагийн шатанд зориулагдсан. Одоо хоосон байж болно.

## Технологи

| Хэсэг | Ашигласан зүйл |
| :--- | :--- |
| Апп | Expo SDK 58, React Native 0.88, React 19, Expo Router |
| Хэл | TypeScript (strict) |
| Төлөв ба өгөгдөл | Zustand, TanStack Query |
| Форм ба шалгалт | React Hook Form, Zod |
| Газрын зураг | react-native-maps, Google Maps JavaScript, Places, Routes API |
| Тест | Vitest |

## Төслийн бүтэц

```text
src/
├── app/              Дэлгэцүүд (Expo Router)
│   ├── index.tsx     Зорчигчийн нүүр, чиглэл хайх
│   ├── passenger/    Жолооч сонгох, идэвхтэй аялал
│   ├── payment/      Төлбөр, баримт, CO₂ асуулга
│   ├── driver/       Жолоочийн бүх дэлгэц
│   └── profile.tsx   Горим солих, демо шинэчлэх
├── components/       Дахин ашиглах UI, газрын зураг
├── features/
│   ├── demo/         Зорчигчийн төлөв, демо өгөгдөл
│   ├── driver/       Жолоочийн төлөв, логик, демо өгөгдөл
│   ├── maps/         Байршил хайх, маршрут тооцох
│   └── ui/           Навигаци, харилцах цонх
└── theme/            Өнгө, зай зэрэг дизайны утгууд
packages/domain/      UI-аас хамааралгүй бизнес дүрэм ба тест
docs/                 Техникийн баримтууд
```

`packages/domain`-ийн үнэ, CO₂ тооцоог апп шууд ашигладаг. Маршрут тааруулах, захиалгын төлөв шилжүүлэх дүрмүүд бичигдэж, тестлэгдсэн ч дэлгэцүүдэд хараахан холбогдоогүй.

## Тооцоолол

### Үнэ

Нэг зорчигчийн үнэ дараах хоёрын **багатай** нь тэнцэж, 100₮ рүү доош бүхэлтгэгдэнэ:

- `600₮ × хамт явах км`
- `500₮ × (хамт явах км + тойруу км) ÷ (0.9 × зорчигчийн тоо)`

Энд 500₮ нь машины 1 км-ийн зардал. Платформын 10% шимтгэл үнэд багтсан, зорчигчоос нэмж авахгүй.

6 км хамт явж, 1 км тойрсон аяллын жишээ (машины зардал 3,500₮, такси ≈ 12,000₮):

| Зорчигч | Нэг хүний үнэ | Жолоочид нийт |
| :---: | ---: | ---: |
| 1 | 3,600₮ | 3,240₮ |
| 2 | 1,900₮ | 3,420₮ |
| 3 | 1,200₮ | 3,240₮ |

Эхний 3 минутын хүлээлт үнэгүй. Түүнээс хойш бүтэн минут тутамд 500₮ нэмэгдэх боловч зардлын дээд хязгаараас хэтрэхгүй.

Код: [pricing.ts](packages/domain/src/engines/pricing.ts)

### CO₂

```text
цэвэр хэмнэлт (кг) = (орлосон машины км − тойруу км) × 0.2079 − дижитал ул мөр
```

Коэффициент нь 0.09 л/км × 2.31 кг/л. Зорчигч автобусаар, алхаж явах эсвэл огт явахгүй байсан гэж хариулбал орлосон км 0 болно. Демо нэг аялалд 0.02 кг дижитал ул мөр тооцдог. Эдгээр нь хэмжилт биш, тооцоолсон үнэлгээ.

Код: [co2.ts](packages/domain/src/engines/co2.ts)

## Демо ба бодит хувилбар

| Хэсэг | Одоо | Төлөвлөсөн |
| :--- | :--- | :--- |
| Өгөгдөл | Утасны санах ойд, түр | Supabase (PostgreSQL + PostGIS) |
| Захиалга | Нэг төхөөрөмж дээрх симуляци | Сервер ба Realtime |
| Газрын зураг | Демо байршил эсвэл Google-ийг аппаас шууд дуудах | Серверээр дамжсан хүсэлт |
| Төлбөр | Демо QR, бэлэн мөнгөний тэмдэглэгээ | QPay |
| Жолооч баталгаажуулалт | Демо баримт | Бодит KYC |
| Дуудлага, SMS, SOS | Зөвхөн мэдэгдлийн цонх | Бодит холболт |

> **Анхаар:** Демо SOS товч хаашаа ч дуудлага, мэдэгдэл илгээхгүй. Бодит аюулын үед 102 эсвэл 103 руу өөрөө залгана уу.

Бодит хувилбарт үнэ, төлбөр, захиалгын төлөв, CO₂-ийн эцсийн тооцоог сервер хийнэ. Нарийвчилсан GPS өгөгдлийг 30 хоногийн дараа устгана.

<details>
<summary>Төлөвлөсөн өгөгдлийн сангийн схем (хэрэгжээгүй)</summary>

```mermaid
erDiagram
    USERS ||--o| DRIVER_KYC : "баталгаажуулна"
    USERS ||--o{ DRIVER_ROUTES : "нийтэлнэ"
    DRIVER_ROUTES ||--o{ BOOKINGS : "агуулна"
    USERS ||--o{ BOOKINGS : "захиална"
    BOOKINGS ||--o| PAYMENTS : "төлнө"
    BOOKINGS ||--o| IMPACT_LOGS : "бүртгэнэ"
    BOOKINGS ||--o{ SAFETY_EVENTS : "үүсгэнэ"

    USERS {
        uuid id PK
        string phone UK
        string name
        string gender
        string role
        float rating_avg
        boolean is_verified
    }
    DRIVER_KYC {
        uuid user_id PK,FK
        string id_status
        string license_status
        string vehicle_plate
        string vehicle_model
        string insurance_status
        string selfie_status
        string bank_account
    }
    DRIVER_ROUTES {
        uuid id PK
        uuid driver_id FK
        geometry origin_geo
        geometry dest_geo
        geometry route_polyline
        timestamp departure_time
        boolean is_recurring
        int total_seats
        int available_seats
        float max_detour_km
        boolean female_only
        string status
    }
    BOOKINGS {
        uuid id PK
        uuid route_id FK
        uuid passenger_id FK
        geometry pickup_geo
        geometry dropoff_geo
        float shared_km
        float detour_km
        string pin_code
        string status
        int wait_fee
        int final_price
    }
    PAYMENTS {
        uuid id PK
        uuid booking_id FK
        string method
        int amount_paid
        int refund_amount
        int platform_fee
        int driver_payout
        string status
    }
    IMPACT_LOGS {
        uuid id PK
        uuid booking_id FK
        string counterfactual_mode
        float replaced_km
        float detour_km
        float net_co2_kg
        int money_saved_mnt
    }
    SAFETY_EVENTS {
        uuid id PK
        uuid booking_id FK
        uuid triggered_by FK
        string event_type
        geometry location_geo
        timestamp expires_at
    }
```

</details>

<details>
<summary>Төлөвлөсөн API (хэрэгжээгүй)</summary>

| Метод ба Зам | Үүрэг | Хэрэглэгч |
| :--- | :--- | :--- |
| `POST /api/routes` | Жолооч чиглэл нийтлэх, урьдчилсан орлого/шатахууны нөхөлт тооцох | Жолооч |
| `POST /api/match` | Чиглэл, цаг, тойруу зам, хүйсийн шүүлтүүрээр жолооч хайх | Зорчигч / SMS |
| `POST /api/bookings` | Захиалга үүсгэж жолоочид 15 сек хүсэлт илгээх | Зорчигч |
| `PATCH /api/bookings/[id]/status` | Хүлээн авах, татгалзах, ирлээ мэдэгдэх, дуусгах | Жолооч / Зорчигч |
| `POST /api/bookings/[id]/verify-pin` | 4 оронтой PIN шалгаж аяллыг `IN_PROGRESS` төлөвт оруулах | Жолооч |
| `POST /api/payments/qpay` | QPay QR үүсгэх болон төлбөр баталгаажуулах (Webhook / Mock) | Зорчигч |
| `POST /api/bookings/[id]/impact` | Орлуулалтын асуулга хадгалж цэвэр CO₂ тооцох | Зорчигч |
| `POST /api/safety/sos` | SOS мэдэгдэл үүсгэж байршил, машины мэдээлэл илгээх | Хоёр тал |
| `GET /api/dashboard/metrics` | Нийт хамтарсан аялал, суудал, хэмнэсэн км, цэвэр CO₂ | Нээлттэй / Админ |

</details>

## Хөгжүүлэлт

Өөрчлөлт оруулсны дараа дараах шалгалтуудыг ажиллуулна:

```bash
npm run lint
npm run typecheck
npm run test
npm run build      # вэб хувилбарыг dist/ руу гаргана
```

- Кодын нэршил, commit мессеж англиар, хэрэглэгчид харагдах текст монголоор байна.
- `any` ашиглахгүй. Бизнес дүрмийг дэлгэцэд биш, `packages/domain`-д бичнэ.
- Демо горимд бодит төлбөр, SMS, SOS, хувийн мэдээллийн холболт нэмэхгүй.

Бүрэн дүрмийг [AGENTS.md](AGENTS.md)-ээс үзнэ үү.

## Бусад баримт

- [ARCHITECTURE.md](ARCHITECTURE.md): архитектур ба аюулгүй байдлын зааг
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): хөгжүүлэлтийн үе шат
- [docs/DECISION_LOG.md](docs/DECISION_LOG.md): техникийн шийдвэрүүд
- [docs/TESTING.md](docs/TESTING.md): тест ба гараар шалгах алхам
- [docs/DATABASE.md](docs/DATABASE.md), [docs/API.md](docs/API.md): серверийн төлөвлөгөө
