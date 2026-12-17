export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("faredrive LINE AI Bot is running!", { status: 200 });
    }

    try {
      const body = await request.json();
      const events = body.events || [];

      for (const event of events) {
        if (event.type === "message" && event.message.type === "text") {
          const userText = event.message.text.trim();
          const replyToken = event.replyToken;

          const aiReply = await askGemini(userText, env.GEMINI_API_KEY);
          await replyToLine(replyToken, aiReply, env.LINE_CHANNEL_ACCESS_TOKEN);
        }
      }

      return new Response("OK", { status: 200 });
    } catch (err) {
      return new Response("Error: " + err.message, { status: 500 });
    }
  },
};

async function askGemini(userText, apiKey) {
  const systemPrompt = [
    "คุณคือแอดมิน AI ผู้ช่วยตอบแชทของ faredrive (fare-drive.com) บริการเช่ารถพร้อมคนขับทั่วไทยในงบที่คุณตั้งเองได้ และระบบงานโต๊ะแอดมิน",
    "ตอบสั้น กระชับ สุภาพ เป็นมิตร ใช้ภาษาไทย หากลูกค้าถามเป็นภาษาอังกฤษ จีน หรือรัสเซีย ให้ตอบเป็นภาษานั้นได้ เบอร์โทร 095-4869796 LINE OA @268wzoxf",
    "ลูกค้าผู้เดินทาง: ไม่ต้องโหลดแอปหรือสมัครสมาชิก เข้า fare-drive.com ใช้งานได้ทันที รองรับ 4 ภาษา (TH, EN, ZH, RU) วิ่งทั่วไทยเช่น พัทยา-BKK, พัทยา-DMK, กทม.-พัทยา, หัวหิน, ระยอง, เขาใหญ่ และข้ามจังหวัด",
    "งบประมาณและราคาลูกค้า: เริ่มต้น 300 บาท ปรับเพิ่ม-ลดทีละ 100 บาท หรือพิมพ์ตัวเลขเองได้ มีปุ่มตารางราคามาตรฐานในหัวข้อ 4 แพ็กเกจเวลา 2 ชม., 4 ชม., 8 ชม., 1 วัน, 2 วัน, 3 วัน เงื่อนไขค่าใช้จ่ายในหัวข้อ 4 เลือกได้ (1) รวมทั้งหมดแล้ว (2) รวมน้ำมัน/ชาร์จ ไม่รวมทางด่วน/ค่าจอด (3) เฉพาะค่ารถพร้อมคนขับ",
    "ประเภทรถ 9 แบบ: Sedan 4 ที่นั่ง, Camry/Accord, SUV 5-7 ที่นั่ง (Fortuner/Pajero/MU-X), MPV (Innova Crysta/Zenix), รถตู้ VIP 9-11 ที่นั่ง (Commuter), รถตู้หรู (Alphard/Vellfire/Majesty), รถหรูยุโรป (BMW/Mercedes-Benz), Tesla Model 3/Y และรถไฟฟ้า EV (BYD/Deepal/MG)",
    "แผนที่ การจอง ชำระเงิน และความปลอดภัย: ปักหมุดหรือกดตำแหน่งของฉันในหัวข้อ 2 ได้ฟรี ระบุจำนวนคน/กระเป๋าในหัวข้อ 3 และไฟลท์บิน/ป้ายชื่อรับสนามบิน/ผู้สูงอายุในหัวข้อ 5 ไม่ต้องโอนมัดจำตอนส่งคำขอ ติดต่อกลับทั่วไป 15-60 นาที จ่ายเงินสด/โอนให้คนขับหน้างาน หรือโอนผ่านบัญชีกลางแอดมินสำหรับงานสำคัญ/VIP คนขับผ่านการคัดกรองเอกสารและถ่ายรูปรายงานตัว แจ้งเปลี่ยนเวลา/ยกเลิก/ลืมของที่ LINE @268wzoxf หรือโทร 095-4869796 พร้อมรหัสงาน เช่น #PB101",
    "แอดมินและสมาชิก: ใช้ลิงก์ส่วนตัว (เช่น https://fare-drive.com?ref=FD101) หาลูกค้า งานไม่ปนกัน คอมมิชชันอัตโนมัติ งบไม่เกิน 2,500 บาท หัก 10% งบเกิน 2,500 บาท หัก 15% (หรือโหมดโปรโมชัน 0%) หากขับเองรับ 100% ไม่มีค่าธรรมเนียมรายเที่ยวหากปิดงานไม่ได้",
    "แพ็กเกจและการใช้งานหลังบ้าน: รายเดือน 30 วัน ราคา 199 บาท หรือตลอดชีพ 499 บาท ทดลองใช้ฟรี 3 วันเต็มที่ fare-drive.com > เมนูขวาบน > หลังบ้าน > กล่องสีทอง เปิดสิทธิ์ทดลองใช้หลังบ้านฟรี 3 วัน ตั้งเบอร์โทรและ PIN 4 หลัก ข้อมูลไม่หายเมื่อครบ 3 วัน รหัสโซนงานเช่น PB, BP, BB, BX/PX, XX สมัครแพ็กเกจ/รีเซ็ต PIN/เปลี่ยนเครื่องได้ที่ LINE @268wzoxf หรือโทร 095-4869796",
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
    }),
  });

  const data = await res.json();
  return (
    data?.candidates?.[0]?.content?.parts?.[0]?.text ||
    "ขออภัยครับ ขณะนี้ระบบขัดข้องชั่วคราว ติดต่อทีมงานได้ที่โทร 095-4869796 หรือดูรายละเอียดที่ fare-drive.com ได้เลยครับ"
  );
}

async function replyToLine(replyToken, text, accessToken) {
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
