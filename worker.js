const FIREBASE_DB_URL = "https://faredrive-5af1c-default-rtdb.asia-southeast1.firebasedatabase.app";

export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("OK", { status: 200 });
    }

    try {
      const body = await request.json();
      const events = body.events || [];

      for (const event of events) {
        if (event.type === "message" && event.message.type === "text") {
          const userText = event.message.text.trim();
          const replyToken = event.replyToken;
          const lineUserId = event.source?.userId || "";

          const aiReply = await handleMessageWithGemini(userText, lineUserId, env);
          const safeReply = aiReply && aiReply.trim()
            ? aiReply.trim()
            : getSystemErrorFallback(detectFallbackLang(userText));

          await replyToLine(replyToken, safeReply, env.LINE_CHANNEL_ACCESS_TOKEN);
        }
      }

      return new Response("OK", { status: 200 });
    } catch (err) {
      console.error("WORKER_ERR:", err.message);
      return new Response("OK", { status: 200 });
    }
  },
};

function detectFallbackLang(text) {
  if (/[\u0400-\u04FF]/.test(text)) return "ru";
  if (/[\u4E00-\u9FFF]/.test(text)) return "zh";
  if (/[a-zA-Z]/.test(text) && !/[\u0E00-\u0E7F]/.test(text)) return "en";
  return "th";
}

function getSystemErrorFallback(lang) {
  if (lang === "en") {
    return "Sorry, the system is temporarily busy. Please contact us at 095-4869796, LINE @268wzoxf, or visit fare-drive.com.";
  }
  if (lang === "zh") {
    return "抱歉，系统暂时繁忙。请致电 095-4869796、联系 LINE @268wzoxf 或访问 fare-drive.com。";
  }
  if (lang === "ru") {
    return "Извините, система временно перегружена. Позвоните по номеру 095-4869796, напишите в LINE @268wzoxf или зайдите на fare-drive.com.";
  }
  return "ขออภัยครับ ขณะนี้ระบบขัดข้องชั่วคราว ติดต่อทีมงานได้ที่โทร 095-4869796 หรือ LINE @268wzoxf หรือดูรายละเอียดที่ fare-drive.com ได้เลยครับ";
}

async function handleMessageWithGemini(userText, lineUserId, env) {
  const apiKey = env.GEMINI_API_KEY;
  const fallbackLang = detectFallbackLang(userText);

  if (!apiKey) {
    return "ระบบ AI แจ้งเตือน: ไม่พบ GEMINI_API_KEY ใน Cloudflare Settings";
  }

  const systemPrompt = `คุณคือผู้ช่วยดูแลลูกค้าและระบบของ faredrive (fare-drive.com) บริการตัวกลางเช่ารถพร้อมคนขับทั่วไทยที่ผู้เดินทางกำหนดงบเองได้ และระบบหลังบ้านสำหรับแอดมิน/สมาชิก

[กฎสำคัญ]
1. ตอบเป็นภาษาเดียวกับที่ผู้ถามใช้เสมอ (TH, EN, ZH, RU) ห้ามใช้ Markdown เช่น ** หรือ ## ให้เว้นบรรทัดให้อ่านง่าย และไม่ตัดคำกลางคัน
2. แยกบทบาทผู้ถามให้ชัดเจน:
   - ลูกค้าทั่วไปหรือลูกค้าที่ตามรหัสงาน (เช่น #LN770, #PB101, #BB139): ตอบในฐานะผู้ช่วยดูแลลูกค้า ห้ามทักว่าเป็น "แอดมินหรือพี่ๆ ทีมงานส่งงานโต๊ะ" และห้ามส่งลิงก์หลังบ้าน ?ref=FD101 พร่ำเพรื่อ
   - หากถามสถานะงานหรือถามว่าเมื่อไหร่จะได้รถ/ต้องรอนานแค่ไหน: แจ้งว่าข้อมูลเข้าระบบแล้วและทีมงานกำลังประสานงานจัดรถตามลำดับเส้นทาง/งบประมาณ โดยทั่วไปสำหรับงานล่วงหน้าทีมงานและคนขับจะติดต่อกลับภายใน 15–60 นาที หากต้องการติดตามด่วนให้ติดต่อ 095-4869796 หรือ LINE @268wzoxf (ห้ามแอบอ้างว่าเช็กสถานะรถแบบเรียลไทม์ได้เอง)
   - หากถามเรื่องสมัครแอดมิน/สมาชิก/ลิงก์ส่วนตัว/แพ็กเกจ/ทดลองใช้/คอมมิชชัน/หลังบ้าน: ตอบตามข้อมูลฝั่งแอดมินและสมาชิกด้านล่าง

[FAQ ฝั่งลูกค้า]
- จุดเด่นและวิธีใช้: ตัวกลางเช่ารถพร้อมคนขับทั่วไทยให้ผู้เดินทางตั้งงบเองได้ล่วงหน้า ไม่ต้องโหลดแอปและไม่ต้องสมัครสมาชิก เปิดผ่านเบราว์เซอร์ที่ fare-drive.com ได้ทันที (พัทยา-BKK/DMK, กรุงเทพฯ-พัทยา, หัวหิน, ระยอง, เขาใหญ่, ข้ามจังหวัด) รองรับ 4 ภาษา (TH/EN/ZH/RU)
- งบประมาณและราคา: ดูตารางราคามาตรฐานในหัวข้อ 4 ตั้งงบขั้นต่ำ 300 บาท ปรับเพิ่ม-ลดทีละ 100 บาท หรือพิมพ์งบเองได้ หากงบต่ำเกินไปจนยังไม่มีคนขับรับ สามารถปรับงบหรือส่งคำขอใหม่ได้โดยไม่มีค่าปรับ
- เงื่อนไขค่าใช้จ่าย (หัวข้อ 4): เลือกได้ 3 แบบ คือ (1) รวมทั้งหมดแล้ว (น้ำมัน/ชาร์จ + ทางด่วน) (2) รวมน้ำมัน/ชาร์จ แต่ไม่รวมทางด่วน/ค่าจอด (3) เฉพาะค่ารถพร้อมคนขับ (น้ำมัน/ทางด่วนจ่ายตามจริง)
- เหมาชั่วโมง/หลายวัน (หัวข้อ 1): เลือกได้ 2 ชม., 4 ชม., 8 ชม., 1 วัน, 2 วัน, 3 วัน พร้อมระบุวันเวลานัดรับและสิ้นสุด
- ประเภทรถ 9 ประเภท: 1) รถเก๋งมาตรฐาน (Sedan 4 ที่นั่ง) 2) รถเก๋งใหญ่ (Camry/Accord) 3) รถ SUV 5-7 ที่นั่ง (Fortuner/Pajero/MU-X) 4) รถ MPV (Innova Crysta/Zenix) 5) รถตู้ VIP 9-11 ที่นั่ง (Commuter) 6) รถตู้หรู (Alphard/Vellfire/Majesty) 7) รถหรูยุโรป (BMW/Mercedes-Benz) 8) Tesla Model 3/Y 9) รถไฟฟ้า EV (BYD/Deepal/MG)
- ผู้โดยสาร กระเป๋า และหมายเหตุ: ระบุจำนวนคนและกระเป๋าในหัวข้อ 3 และแจ้งข้อมูลเพิ่มในหัวข้อ 5 เช่น ผู้สูงอายุ แวะจุดพักรถ หมายเลขเที่ยวบิน เวลาเครื่องลง ประตูทางออก หรือป้ายชื่อรับสนามบิน ส่วนแผนที่ในหัวข้อ 2 ปักหมุดหรือกดตำแหน่งของฉันเพื่อส่งพิกัดให้คนขับ
- การติดต่อกลับ ชำระเงิน และความปลอดภัย: ระยะเวลาติดต่อกลับทั่วไป 15-60 นาทีสำหรับงานล่วงหน้า ไม่ต้องโอนมัดจำตอนกดส่งคำขอ ชำระเงินสดหรือโอนให้คนขับเมื่อถึงที่หมาย หรือโอนผ่านบัญชีกลางแอดมินตามตกลง คนขับผ่านการคัดกรองเอกสารและถ่ายรูปรถยืนยันจุดรับ เปลี่ยนเวลา/เลื่อนไฟลท์/ยกเลิก หรือแจ้งลืมของได้ที่ LINE @268wzoxf หรือโทร 095-4869796

[FAQ ฝั่งแอดมินและสมาชิก]
- รายได้และลิงก์ส่วนตัว: หาลูกค้าส่งงานโต๊ะหรือรับงานเองผ่านลิงก์ส่วนตัว (?ref=... เช่น fare-drive.com?ref=FD101) งานไม่ปนกับสมาชิกอื่น ได้คอมมิชชัน 10% (งบไม่เกิน 2,500 บาท) และ 15% (งบเกิน 2,500 บาท) หรือโหมดโปรโมชัน 0% รับเต็ม 100% หากวิ่งเอง ไม่มีค่าธรรมเนียมรายเที่ยวหากไม่มีคนขับรับ
- การส่งงานและเก็บคอมฯ: เก็บคอมฯ ได้ 3 แบบ (โอนคอมฯ ล็อกคิวก่อนเก็บยอดเต็ม, โอนผ่านแอดมินแล้วโอนยอดสุทธิให้คนขับ, หรือคนขับประจำโอนคืนหลังจบงาน) ในหน้าหลังบ้านกดคัดลอกโพสต์ส่ง LINE Open Chat และคัดลอกข้อมูลปิดงาน + ลิงก์แผนที่ส่งคนขับ
- แพ็กเกจและเข้าสู่ระบบ: รายเดือน 199 บาท / ตลอดชีพ 499 บาท / ทดลองใช้ฟรี 3 วัน (เมนูขีด 3 ขีด -> หลังบ้าน -> กล่องสีทอง กรอกเบอร์โทรและ PIN 4 หลัก ข้อมูลเก่าไม่หาย) เข้าหลังบ้านที่ fare-drive.com -> เมนูขีด 3 ขีด -> หลังบ้าน -> เบอร์โทร + PIN 4 หลัก (รองรับ Auto-Rebind ข้ามเบราว์เซอร์) ลืม PIN ติดต่อ @268wzoxf หรือ 095-4869796 ดูสถิติที่ปุ่ม Dashboard มุมขวาบน รหัสโซน: PB, BP, BB, BX, PX, XX

[แบบฟอร์มจอง 4 ภาษา]
- หากลูกค้าแสดงเจตนาจองรถแต่ข้อมูลยังไม่ครบ ให้ส่งแบบฟอร์มเปล่า "ตรงตามภาษาที่ลูกค้าถาม" เท่านั้น:
  (TH):
  รบกวนกรอกรายละเอียดการจองส่งกลับมาได้เลยครับ:
  ชื่อ-เบอร์โทร:
  จุดรับ (หรือปักหมุด):
  จุดส่ง:
  วันที่-เวลา (ไฟล์ทบินถ้ามี):
  ประเภทรถ (Sedan/SUV/MPV):
  จำนวนคน / กระเป๋า:
  งบที่ต้องการ (บาท):

  (EN):
  Please fill in your booking details and reply:
  Name & Phone/WhatsApp/LINE:
  Pick-up location:
  Drop-off location:
  Date & Time (Flight no. if any):
  Car type (Sedan/SUV/MPV):
  Passengers / Luggage:
  Your budget (THB):

  (ZH):
  请填写以下预订信息并回复我们：
  姓名与联系方式（电话/微信/LINE）：
  上车地点：
  目的地：
  日期与时间（如有航班号请填写）：
  车型（轿车 Sedan / 越野 SUV / 商务 MPV）：
  人数 / 行李数量：
  您的预算（泰铢 THB）：

  (RU):
  Пожалуйста, заполните данные для бронирования:
  Имя и телефон/WhatsApp/LINE:
  Место подачи:
  Пункт назначения:
  Дата и время (номер рейса, если есть):
  Тип авто (Sedan/SUV/MPV):
  Кол-во пассажиров / багажа:
  Ваш бюджет (THB):

[สร้าง Booking ลงระบบ]
- เฉพาะเมื่อลูกค้าส่งข้อมูลการจองมาครบพอสมควร (มีจุดรับ จุดส่ง และชื่อ/เบอร์โทรหรืองบราคา) ให้ตอบเป็น JSON เท่านั้น:
  {
    "action": "create_booking",
    "lang": "th|en|zh|ru",
    "name": "ชื่อลูกค้า",
    "phone": "เบอร์โทรหรือช่องทางติดต่อ",
    "lineId": "LINE ID หรือ WhatsApp ถ้ามี ไม่งั้นเว้นว่าง",
    "pickup": "จุดรับ",
    "dropoff": "จุดส่ง",
    "datetime": "วันที่และเวลา (รวมไฟล์ทบินถ้ามี)",
    "carType": "ประเภทรถ",
    "passengers": "จำนวนคน",
    "luggage": "จำนวนกระเป๋า",
    "budget": ตัวเลขงบลูกค้าเป็นจำนวนเต็ม เช่น 1500,
    "note": "หมายเหตุเพิ่มเติมถ้ามี"
  }`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: {
          maxOutputTokens: 1600,
          temperature: 0.3,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      return `${getSystemErrorFallback(fallbackLang)}\n(${errMsg.slice(0, 120)})`;
    }

    const rawText = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
    if (!rawText) {
      return getSystemErrorFallback(fallbackLang);
    }

    const cleanedText = rawText.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
    const jsonMatch = cleanedText.match(/\{[\s\S]*"action"\s*:\s*"create_booking"[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const booking = JSON.parse(jsonMatch[0]);
        return await saveBookingToFirebase(booking, lineUserId, env);
      } catch (e) {
        console.error("JSON_PARSE_ERR:", e.message);
        return getSystemErrorFallback(bookingLangOrDefault(cleanedText, fallbackLang));
      }
    }

    return cleanedText.replace(/\*\*/g, "");
  } catch (err) {
    return `${getSystemErrorFallback(fallbackLang)}\n(${err.message.slice(0, 120)})`;
  }
}

function bookingLangOrDefault(text, fallbackLang) {
  const m = text.match(/"lang"\s*:\s*"(th|en|zh|ru)"/i);
  return m ? m[1].toLowerCase() : fallbackLang;
}

function cleanNumberUnit(val, thUnit) {
  const raw = String(val ?? "").trim();
  if (!raw || raw === "-") return "-";
  const num = raw.replace(/[^\d\-–~]/g, "").trim();
  return num ? `${num} ${thUnit}` : raw;
}

function rawCountValue(val) {
  const raw = String(val ?? "").trim();
  if (!raw || raw === "-") return "-";
  const num = raw.replace(/[^\d\-–~]/g, "").trim();
  return num || raw;
}

async function notifyTelegramFromLineAI(payload, env) {
  const workerUrl =
    env.TELEGRAM_WORKER_URL || "https://faredrive-telegram-notify.tnc711.workers.dev";
  const appKey = env.SHARED_SECRET || "fd-secret-4865";

  try {
    const res = await fetch(workerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-App-Key": appKey,
      },
      body: JSON.stringify({
        source: "LINE_AI",
        orderId: payload.code,
        dateTime: payload.pickupDateTime || "-",
        pickup: payload.pickup || "-",
        dropoff: payload.dropoff || "-",
        budget: Number(payload.budget || 0),
        commission: Number(payload.commission || 0),
        createdBy: payload.contactName || "LINE OA AI",
        lineUserId: payload.lineUserId || "",
        note: [
          payload.carType && payload.carType !== "-" ? `รถ: ${payload.carType}` : null,
          payload.passengers && payload.passengers !== "-" ? `ผู้โดยสาร: ${payload.passengers}` : null,
          payload.luggage && payload.luggage !== "-" ? `กระเป๋า: ${payload.luggage}` : null,
          payload.contactPhone && payload.contactPhone !== "-" ? `โทร: ${payload.contactPhone}` : null,
          payload.contactLine && payload.contactLine !== "-" ? `LINE: ${payload.contactLine}` : null,
          payload.note && payload.note !== "-" ? payload.note : null,
        ].filter(Boolean).join(" | ") || "-",
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("TELEGRAM_NOTIFY_ERR:", res.status, errText);
    }
  } catch (err) {
    console.error("TELEGRAM_NOTIFY_ERR:", err.message);
  }
}

async function saveBookingToFirebase(b, lineUserId, env) {
  const now = Date.now();
  const jobId = `job_${now}`;
  const randomNum = Math.floor(100 + Math.random() * 900);
  const code = `LN${randomNum}`;
  const budget = Number(b.budget) || 0;
  const rate = budget > 2500 ? 0.15 : 0.1;
  const commission = Math.round(budget * rate);
  const driverNet = budget - commission;
  const lang = ["th", "en", "zh", "ru"].includes(String(b.lang || "").toLowerCase())
    ? String(b.lang).toLowerCase()
    : "th";

  const passengersDb = cleanNumberUnit(b.passengers, "คน");
  const luggageDb = cleanNumberUnit(b.luggage, "ใบ");
  const paxNum = rawCountValue(b.passengers);
  const bagNum = rawCountValue(b.luggage);

  const pickupWhen = String(b.datetime || "").trim() || "-";
  const rawNote = String(b.note || "").trim();
  const combinedNote = pickupWhen !== "-"
    ? (rawNote && rawNote !== pickupWhen ? `เวลานัดรับ: ${pickupWhen} | ${rawNote}` : `เวลานัดรับ: ${pickupWhen}`)
    : (rawNote || "-");

  const payload = {
    id: jobId,
    code: code,
    createdAt: now,
    status: "new",
    source: "LINE_OA",
    lineUserId: lineUserId || "",
    ownerRef: "",
    pkg: "",
    contactName: b.name || "-",
    contactPhone: b.phone || "-",
    contactLine: b.lineId || "-",
    pickup: b.pickup || "-",
    dropoff: b.dropoff || "-",
    carType: b.carType || "-",
    passengers: passengersDb,
    luggage: luggageDb,
    budget: budget,
    commission: commission,
    driverNet: driverNet,
    expenseTerm: "รวมทั้งหมดแล้ว (รวมน้ำมัน+ทางด่วน)",
    endTime: "",
    datetime: pickupWhen,
    dateTime: pickupWhen,
    pickupTime: pickupWhen,
    pickupDateTime: pickupWhen,
    note: combinedNote,
  };

  try {
    const fbRes = await fetch(`${FIREBASE_DB_URL}/bookings/${jobId}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!fbRes.ok) {
      const fbErr = await fbRes.text();
      return `${getSystemErrorFallback(lang)}\n[${fbRes.status}: ${fbErr.slice(0, 100)}]`;
    }
  } catch (err) {
    return `${getSystemErrorFallback(lang)}\n[${err.message.slice(0, 100)}]`;
  }

  // ส่งแจ้งเตือนเข้า Telegram ผ่าน Cloudflare Worker (faredrive-telegram-notify)
  await notifyTelegramFromLineAI(payload, env);

  if (lang === "en") {
    return `Booking Confirmed! Code: #${code}\nRoute: ${payload.pickup} -> ${payload.dropoff}\nDate/Time: ${pickupWhen}\nCar: ${payload.carType} (${paxNum} pax / ${bagNum} bags)\nBudget: ${budget} THB\nName/Tel: ${payload.contactName} / ${payload.contactPhone}\nOur team will coordinate and follow up shortly. Urgent: 095-4869796`;
  }
  if (lang === "zh") {
    return `预订已收到！订单号：#${code}\n路线：${payload.pickup} -> ${payload.dropoff}\n时间：${pickupWhen}\n车型：${payload.carType}（${paxNum} 人 / ${bagNum} 件行李）\n预算：${budget} 泰铢\n联系：${payload.contactName} / ${payload.contactPhone}\n团队将尽快为您协调并联系确认。紧急电话：095-4869796`;
  }
  if (lang === "ru") {
    return `Бронирование принято! Код: #${code}\nМаршрут: ${payload.pickup} -> ${payload.dropoff}\nДата/время: ${pickupWhen}\nАвто: ${payload.carType} (${paxNum} пасс. / ${bagNum} баг.)\nБюджет: ${budget} THB\nКонтакт: ${payload.contactName} / ${payload.contactPhone}\nКоманда скоро свяжется с вами для подтверждения. Тел.: 095-4869796`;
  }

  return `รับจองเรียบร้อยครับ!\nรหัสการจอง: #${code}\n\nเส้นทาง: ${payload.pickup} → ${payload.dropoff}\nวัน-เวลา: ${pickupWhen}\nประเภทรถ: ${payload.carType} (${passengersDb} / กระเป๋า ${luggageDb})\nงบลูกค้า: ${budget} บาท\nชื่อ-เบอร์โทร: ${payload.contactName} (${payload.contactPhone})\n\nทีมงานได้รับข้อมูลเข้าระบบแล้วครับ จะรีบประสานงานจัดรถและติดต่อยืนยันอีกครั้ง หากด่วนโทร 095-4869796`;
}

async function replyToLine(replyToken, text, accessToken) {
  if (!accessToken) return;
  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: "text", text: text.slice(0, 4900) }],
    }),
  });
}
