
const nodemailer = require("nodemailer");

const sendEmail = async ({ to, subject, text }) => {
    console.log("EMAIL exists:", !!process.env.EMAIL);
    console.log("EMAIL_PASSWORD exists:", !!process.env.EMAIL_PASSWORD);


  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: process.env.EMAIL,
    to,
    subject,
    text,
  });
};

module.exports = sendEmail;
