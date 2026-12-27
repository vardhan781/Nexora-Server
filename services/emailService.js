import nodemailer from "nodemailer";
import fs from "fs/promises";
import path from "path";
import Handlebars from "handlebars";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const templatesDirectory = path.join(__dirname, "../templates/emails");

const layoutsDirectory = path.join(templatesDirectory, "layouts");

const allowedTemplates = [
  "leave/leaveRequested",
  "leave/leaveApproved",
  "leave/leaveRejected",
];

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const compileTemplate = async (filePath, data) => {
  const content = await fs.readFile(filePath, "utf-8");

  const compiled = Handlebars.compile(content);

  return compiled(data);
};

export const sendEmail = async ({ to, subject, template, data = {} }) => {
  try {
    if (!to || !subject || !template) {
      throw new Error("Email recipient, subject and template are required.");
    }

    if (!allowedTemplates.includes(template)) {
      throw new Error("Invalid email template.");
    }

    const templatePath = path.join(templatesDirectory, `${template}.html`);

    const layoutPath = path.join(layoutsDirectory, "baseEmail.html");

    const templateData = {
      ...data,
      logoUrl: process.env.EMAIL_LOGO_URL,
      currentYear: new Date().getFullYear(),
    };

    const body = await compileTemplate(templatePath, templateData);

    const html = await compileTemplate(layoutPath, {
      ...templateData,
      emailTitle: subject,
      body,
    });

    const info = await transporter.sendMail({
      from: {
        name: process.env.EMAIL_FROM_NAME || "Nexora",
        address: process.env.EMAIL_USER,
      },
      to,
      subject,
      html,
    });

    console.log("Email sent successfully:", info);
    console.log("Email body:", html);

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    console.error("Email sending failed:", error);

    return {
      success: false,
      message: error.message,
    };
  }
};
