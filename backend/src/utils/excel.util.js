const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

/**
 * Generate an Excel report for a given dataset
 * @param {string} fileName - Destination filename
 * @param {string} sheetName - Worksheet name
 * @param {Array} data - Array of objects to include in the report
 */
exports.generateExcel = async (fileName, sheetName, data) => {
  try {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(sheetName);
    
    const reportsDir = path.join(process.cwd(), 'uploads/reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    const filePath = path.join(reportsDir, fileName);

    if (data && data.length > 0) {
      // Define columns based on the first object's keys
      const columns = Object.keys(data[0]).map(key => ({
        header: key.charAt(0).toUpperCase() + key.slice(1),
        key: key,
        width: 20
      }));
      
      worksheet.columns = columns;

      // Add rows
      worksheet.addRows(data);

      // Simple header styling
      worksheet.getRow(1).font = { bold: true };
    } else {
      worksheet.addRow(['No data available']);
    }

    await workbook.xlsx.writeFile(filePath);
    return filePath;
  } catch (error) {
    console.error('Excel Generation Error:', error);
    throw error;
  }
};
