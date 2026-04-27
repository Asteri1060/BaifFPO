const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

/**
 * Generate a PDF report for a given dataset
 * @param {string} fileName - Destination filename
 * @param {string} title - Report title
 * @param {Array} data - Array of objects to include in the report
 */
exports.generatePDF = async (fileName, title, data) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument();
      const reportsDir = path.join(process.cwd(), 'uploads/reports');
      
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      const filePath = path.join(reportsDir, fileName);
      const stream = fs.createWriteStream(filePath);

      doc.pipe(stream);

      // Header
      doc.fontSize(20).text(title, { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'right' });
      doc.moveDown();

      // Content
      if (data && data.length > 0) {
        data.forEach((item, index) => {
          doc.fontSize(14).text(`Item #${index + 1}`, { underline: true });
          Object.entries(item).forEach(([key, value]) => {
            doc.fontSize(11).text(`${key}: ${JSON.stringify(value)}`);
          });
          doc.moveDown(0.5);
        });
      } else {
        doc.text('No data available for this report.');
      }

      doc.end();

      stream.on('finish', () => resolve(filePath));
      stream.on('error', reject);
    } catch (error) {
      reject(error);
    }
  });
};
