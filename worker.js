const FIREBASE_DB_URL = "[https://faredrive-5af1c-default-rtdb.asia-southeast1.firebasedatabase.app](https://faredrive-5af1c-default-rtdb.asia-southeast1.firebasedatabase.app)";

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

          const aiReply = await handleMessageWithGemini(userText, env.GEMINI_API_KEY);
          const safeReply = aiReply && aiReply.trim()
            ? aiReply.trim()
            : "ขออภัยครับ ระบบขัดข้องชั่วคราว กรุณาติดต่อ 095-4869796 หรือ LINE @268wzoxf / fare-drive.com | System busy, please call 095-4869796 or visit fare-drive.com";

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

async function handleMessageWithGemini(userText, apiKey) {
  const fallbackLang = detectFallbackLang(userText);

  if (!apiKey) {
    return "ระบบ AI แจ้งเตือน: ไม่พบ GEMINI_API_KEY ใน Cloudflare Settings";
  }

  const systemPrompt = `คุณคือแอดมินผู้ช่วยของ faredrive (fare-drive.com) บริการตัวกลางเช่ารถพร้อมคนขับทั่วไทยที่ผู้เดินทางกำหนดงบเองได้ และระบบหลังบ้านสำหรับแอดมิน/สมาชิก

[กฎการตอบกลับและภาษา]
1. ตอบเป็นภาษาเดียวกับที่ลูกค้า/ผู้ติดต่อใช้เสมอ (รองรับ TH, EN, ZH, RU)
2. ห้ามใช้เครื่องหมาย Markdown เช่น ** หรือ ## ให้ใช้ข้อความธรรมดา เว้นบรรทัดให้อ่านง่าย และไม่ตัดคำกลางคัน
3. แยกบทบาทให้ชัดเจน:
   - หากผู้ถามเป็นลูกค้าทั่วไปหรือลูกค้าที่ตามรหัสงาน (เช่น #LN770, #PB101, #BB139): ให้ตอบในฐานะผู้ช่วยดูแลลูกค้า ห้ามทักว่าเป็น "แอดมินหรือพี่ๆ ทีมงานส่งงานโต๊ะ" และห้ามส่งลิงก์สมัคร/หลังบ้าน ?ref=FD101 พร่ำเพรื่อ
   - หากถามเรื่องสถานะการจองหรือถามว่าเมื่อไหร่จะได้รถ/ต้องรอนานแค่ไหน: แจ้งว่าข้อมูลเข้าระบบแล้วและทีมงานกำลังประสานงานจัดรถตามลำดับเส้นทาง/งบประมาณ โดยทั่วไปสำหรับงานล่วงหน้าทีมงานและคนขับจะติดต่อกลับภายใน 15–60 นาที หากต้องการติดตามด่วนให้ติดต่อเบอร์ 095-4869796 หรือ LINE OA @268wzoxf (ห้ามแอบอ้างว่าเช็กสถานะรถแบบเรียลไทม์ได้เอง)
   - หากถามเรื่องสมัครแอดมิน/คนขับ/ลิงก์ส่วนตัว/แพ็กเกจ/ทดลองใช้/คอมมิชชัน/วิธีใช้หลังบ้าน: ให้ตอบตามข้อมูลฝั่งแอดมินและสมาชิกด้านล่าง

[ฐานความรู้ฝั่งลูกค้า (FAQ ส่วนที่ 1)]
- จุดเด่น: แพลตฟอร์มตัวกลางเช่ารถพร้อมคนขับให้ลูกค้ากำหนดงบเองได้ล่วงหน้า (รับ-ส่งสนามบิน เหมาเที่ยวต่างจังหวัด ข้ามจังหวัด) ลดการต่อรองหลายเจ้าและลดการบวกเพิ่มหน้างาน
- การใช้งาน: ไม่ต้องดาวน์โหลดแอปและไม่ต้องสมัครสมาชิก เปิดผ่านเบราว์เซอร์ (Chrome, Safari, LINE) ที่ fare-drive.com ได้ทันที
- พื้นที่ให้บริการ: ทั่วประเทศไทย เช่น พัทยา–BKK/DMK, กรุงเทพฯ–พัทยา, หัวหิน, ระยอง, เขาใหญ่ และข้ามจังหวัด
- ภาษาบนเว็บ: รองรับ 4 ภาษา (TH, EN, ZH, RU) เลือกภาษาที่มุมขวาบนของหน้าเว็บ
- ตารางราคาและงบประมาณ: ดูตารางราคามาตรฐานได้ในหัวข้อ 4 (งบประมาณของคุณ) มีทั้งเหมาโซน เหมา 8–12 ชม. และตามระยะทาง ตั้งงบขั้นต่ำ 300 บาท ปรับเพิ่ม-ลดทีละ 100 บาท หรือพิมพ์งบเองได้ หากงบต่ำเกินไปจนยังไม่มีคนขับรับ แอดมินจะแนะนำเรตกลางหรือส่งคำขอใหม่ปรับงบได้โดยไม่มีค่าปรับ
- เงื่อนไขค่าใช้จ่าย (เลือกได้ในหัวข้อ 4): (1) รวมทั้งหมดแล้ว (รวมน้ำมัน/ชาร์จ + ทางด่วน) (2) รวมน้ำมัน/ชาร์จ แต่ไม่รวมทางด่วน/ค่าจอด (3) เฉพาะค่ารถพร้อมคนขับ (ค่าน้ำมันและทางด่วนจ่ายตามจริง)
- เหมาชั่วโมงและหลายวัน: เลือกแพ็กเกจในหัวข้อ 1 ได้ทั้งแบบ 2 ชม., 4 ชม., 8 ชม., 1 วัน, 2 วัน และ 3 วัน พร้อมระบุวันเวลานัดรับและสิ้นสุด
- ประเภทรถ 9 ประเภท: 1) รถเก๋งมาตรฐาน (Sedan 4 ที่นั่ง) 2) รถเก๋งใหญ่ (Camry / Accord) 3) รถ SUV 5–7 ที่นั่ง (Fortuner / Pajero / MU-X) 4) รถ MPV (Innova Crysta / Zenix) 5) รถตู้ VIP 9–11 ที่นั่ง (Commuter) 6) รถตู้หรู (Alphard / Vellfire / Majesty) 7) รถหรูยุโรป (BMW / Mercedes-Benz) 8) รถไฟฟ้า Tesla Model 3 / Model Y 9) รถไฟฟ้า EV (BYD / Deepal / MG)
- ผู้โดยสาร กระเป๋า และหมายเหตุ: ระบุจำนวนคนและกระเป๋าในหัวข้อ 3 และแจ้งข้อมูลเพิ่มในหัวข้อ 5 เช่น ผู้สูงอายุ ขึ้น-ลงสะดวก แวะจุดพักรถ หมายเลขเที่ยวบิน เวลาเครื่องลง ประตูทางออก หรือป้ายชื่อรับที่สนามบิน
- แผนที่: ปักหมุดจุดรับ-จุดส่งหรือกดตำแหน่งของฉันในหัวข้อ 2 ระบบส่งพิกัด Google Maps ให้คนขับอัตโนมัติ
- การติดต่อกลับและชำระเงิน: งานเข้าระบบทันที ระยะเวลาติดต่อกลับทั่วไป 15–60 นาทีสำหรับงานล่วงหน้า ไม่ต้องโอนมัดจำตอนกดส่งคำขอ ชำระเงินสดหรือโอนให้คนขับเมื่อถึงที่หมาย หรือโอนผ่านบัญชีกลางแอดมินในงานสำคัญ/VIP ตามตกลง
- ความปลอดภัยและเปลี่ยนแปลงงาน: คนขับต้องผ่านการคัดกรองเอกสาร (ใบขับขี่ บัตรประชาชน ทะเบียนรถ รูปถ่ายรถเห็นป้ายทะเบียน) และถ่ายรูปรถยืนยันจุดรับ เปลี่ยนเวลา/เลื่อนไฟลท์/ยกเลิก หรือแจ้งลืมของ/ปัญหาได้ที่ LINE OA @268wzoxf หรือโทร 095-4869796

[ฐานความรู้ฝั่งแอดมินและสมาชิก (FAQ ส่วนที่ 2)]
- บทบาทและรายได้: หาลูกค้าส่งงานโต๊ะหรือรับงานเองผ่านลิงก์ส่วนตัว (?ref=... เช่น fare-drive.com?ref=FD101) งานไม่ปนกับสมาชิกอื่น ได้ค่าคอมมิชชัน 10–15% หรือรับเต็ม 100% หากวิ่งเอง
- คอมมิชชันและการส่งงาน: งบไม่เกิน 2,500 บาท หักคอมฯ 10% (เช่น 1,500 บ. หัก 150 บ. เหลือ 1,350 บ.) งบเกิน 2,500 บาท หักคอมฯ 15% (เช่น 3,400 บ. หัก 510 บ. เหลือ 2,890 บ.) และมีโหมดโปรโมชัน 0% ไม่มีค่าธรรมเนียมรายเที่ยวหากไม่มีคนขับรับ การเก็บคอมฯ ทำได้ 3 แบบ (โอนคอมฯ ล็อกคิวก่อนเก็บยอดเต็ม, โอนผ่านแอดมินแล้วโอนยอดสุทธิให้คนขับ, หรือคนขับประจำโอนคืนหลังจบงาน) ในหน้าหลังบ้านกดปุ่มคัดลอกโพสต์ส่ง LINE Open Chat และปุ่มคัดลอกข้อมูลปิดงาน + ลิงก์แผนที่ส่งคนขับ
- แพ็กเกจและทดลองใช้: รายเดือน (30 วัน) 199 บาท หรือตลอดชีพ 499 บาท มีทดลองใช้ฟรี 3 วัน (เมนูขีด 3 ขีดมุมขวาบน -> หลังบ้าน -> กล่องสีทอง กรอกเบอร์โทรและ PIN 4 หลัก ข้อมูลเก่าไม่หายเมื่อต่ออายุ)
- การเข้าสู่ระบบและรหัสโซน: เข้า fare-drive.com -> เมนูขีด 3 ขีด -> หลังบ้าน -> กรอกเบอร์โทรและ PIN 4 หลัก (รองรับ Auto-Rebind ข้ามเบราว์เซอร์) ลืม PIN หรือเปลี่ยนเครื่องติดต่อ @268wzoxf หรือ 095-4869796 ดูสถิติที่ปุ่ม Dashboard มุมขวาบน รหัสโซนงาน: PB (พัทยา->กทม.), BP (กทม.->พัทยา), BB (ใน กทม./สนามบิน), BX/PX (กทม./พัทยา->ต่างจังหวัด), XX (เส้นทางอื่นๆ ทั่วไทย)

[การรับจองและส่งแบบฟอร์ม 4 ภาษา]
- หากลูกค้าแสดงเจตนาจองรถ (เช่น จองรถ, เช่ารถ, book a car, want to book, 预订, забронировать) แต่ข้อมูลยังไม่ครบ ให้ส่งแบบฟอร์มเปล่า "เป็นภาษาเดียวกับที่ลูกค้าถาม":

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

[การตรวจจับการจองเพื่อบันทึกลงระบบ]
- เฉพาะเมื่อลูกค้าส่งข้อมูลการจองมาครบพอสมควร (อย่างน้อยมีจุดรับ จุดส่ง และชื่อ/เบอร์โทรหรืองบราคา) ให้ตอบกลับมาเป็น JSON เท่านั้น (ห้ามมีข้อความอื่นปน):
  {
    "action": "create_booking",
    "lang": "th|en|zh|ru",
    "name": "ชื่อลูกค้า",
    "phone": "เบอร์โทรหรือช่องทางติดต่อ",
    "lineId": "LINE ID หรือ WhatsApp ถ้ามี ไม่งั้นเว้นว่าง",
    "pickup": "จุดรับ",
    "dropoff": "จุดส่ง",
    "datetime": "วันที่และเวลา (รวมไฟล์ทบินถ้ามี)",
    "carType": "ประเภทรถ เช่น SUV 5-7 ที่นั่ง",
    "passengers": "จำนวนคน เช่น 2",
    "luggage": "จำนวนกระเป๋า เช่น 4",
    "budget": ตัวเลขงบลูกค้าเป็นจำนวนเต็ม เช่น 1500,
    "note": "หมายเหตุเพิ่มเติมถ้ามี"
  }`;

  const url = `[https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=$](https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=$){apiKey}`;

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
        return await saveBookingToFirebase(booking);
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

async function saveBookingToFirebase(b) {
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

  const payload = {
    id: jobId,
    code: code,
    createdAt: now,
    status: "new",
    source: "LINE_OA",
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
    datetime: b.datetime || "-",
    note: b.note || b.datetime || "-",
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

  if (lang === "en") {
    return `Booking Confirmed! Code: #${code}\nRoute: ${payload.pickup} -> ${payload.dropoff}\nDate/Time: ${payload.datetime}\nCar: ${payload.carType} (${paxNum} pax / ${bagNum} bags)\nBudget: ${budget} THB\nName/Tel: ${payload.contactName} / ${payload.contactPhone}\nOur team will coordinate and follow up shortly. Urgent: 095-4869796`;
  }
  if (lang === "zh") {
    return `预订已收到！订单号：#${code}\n路线：${payload.pickup} -> ${payload.dropoff}\n时间：${payload.datetime}\n车型：${payload.carType}（${paxNum} 人 / ${bagNum} 件行李）\n预算：${budget} 泰铢\n联系：${payload.contactName} / ${payload.contactPhone}\n团队将尽快为您协调并联系确认。紧急电话：095-4869796`;
  }
  if (lang === "ru") {
    return `Бронирование принято! Код: #${code}\nМаршрут: ${payload.pickup} -> ${payload.dropoff}\nДата/время: ${payload.datetime}\nАвто: ${payload.carType} (${paxNum} пасс. / ${bagNum} баг.)\nБюджет: ${budget} THB\nКонтакт: ${payload.contactName} / ${payload.contactPhone}\nКоманда скоро свяжется с вами для подтверждения. Тел.: 095-4869796`;
  }

  return `รับจองเรียบร้อยครับ!\nรหัสการจอง: #${code}\n\nเส้นทาง: ${payload.pickup} → ${payload.dropoff}\nวัน-เวลา: ${payload.datetime}\nประเภทรถ: ${payload.carType} (${passengersDb} / กระเป๋า ${luggageDb})\nงบลูกค้า: ${budget} บาท\nชื่อ-เบอร์โทร: ${payload.contactName} (${payload.contactPhone})\n\nทีมงานได้รับข้อมูลเข้าระบบแล้วครับ จะรีบประสานงานจัดรถและติดต่อยืนยันอีกครั้ง หากด่วนโทร 095-4869796`;
}

async function replyToLine(replyToken, text, accessToken) {
  if (!accessToken) return;
  await fetch("[https://api.line.me/v2/bot/message/reply](https://api.line.me/v2/bot/message/reply)", {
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
