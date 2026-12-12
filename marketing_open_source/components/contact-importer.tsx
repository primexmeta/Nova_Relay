"use client";

import { useState, useTransition } from 'react';
import ExcelJS from 'exceljs';
import { Upload, FileText, Loader2, FileDown, Type } from 'lucide-react';
import { toast } from 'sonner';

import { importContacts } from '@/app/actions';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type ParsedContact = {
  email: string;
  [key: string]: string;
};

export function ContactImporter({ audienceId }: { audienceId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState<string>('');
  const [inputMode, setInputMode] = useState<'file' | 'csv'>('file');
  const [parsedData, setParsedData] = useState<ParsedContact[]>([]);
  const [isPending, startTransition] = useTransition();

  const handleDownloadSample = async () => {
    // THE FIX: Updated sample data to match our new database schema
    const sampleData = [
      {
        email: "contact@innovatenext.com",
        phone_number: "9876543210",
        company_name: "Innovate Next",
        company_url: "https://innovatenext.com",
        source: "Website"
      },
      {
        email: "info@webweavers.co",
        phone_number: "8765432109",
        company_name: "Web Weavers",
        company_url: "https://webweavers.co",
        source: "LinkedIn"
      },
       {
        email: "hello@datadyne.io",
        phone_number: "7654321098",
        company_name: "Data Dyne",
        company_url: "https://datadyne.io",
        source: "Referral"
      }
    ];

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Contacts");
    
    // Add headers
    const headers = Object.keys(sampleData[0]);
    worksheet.addRow(headers);
    
    // Add data rows
    sampleData.forEach(row => {
      worksheet.addRow(headers.map(header => row[header as keyof typeof row]));
    });
    
    // Style header row
    worksheet.getRow(1).font = { bold: true };
    
    // Generate buffer and download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample_contacts.xlsx';
    link.click();
    window.URL.revokeObjectURL(url);
  };
  
  const parseCSVText = (text: string) => {
    if (!text.trim()) {
      setParsedData([]);
      return;
    }

    try {
      const lines = text.trim().split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        toast.warning("Invalid CSV format", { description: "CSV must have at least a header row and one data row." });
        setParsedData([]);
        return;
      }

      // Parse header row
      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      
      // Parse data rows and deduplicate by email
      const jsonMap = new Map<string, ParsedContact>();
      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        const rowData: ParsedContact = { email: '' };
        
        headers.forEach((header, index) => {
          if (header && values[index]) {
            rowData[header] = values[index];
          }
        });
        
        if (rowData.email && rowData.email.includes('@')) {
          // Normalize email and use as key for deduplication
          const normalizedEmail = rowData.email.toLowerCase().trim();
          jsonMap.set(normalizedEmail, { ...rowData, email: normalizedEmail });
        }
      }

      const validData = Array.from(jsonMap.values());
      setParsedData(validData);

      if (validData.length === 0) {
        toast.warning("No valid contacts found", { description: "Ensure the CSV has an 'email' column with valid email addresses." });
      } else {
        toast.success(`Parsed ${validData.length} contacts`, { description: "Review the data below before importing." });
      }
    } catch (error) {
      console.error("CSV parsing error:", error);
      toast.error("CSV Parsing Error", { description: "Please ensure the CSV format is correct (comma-separated values)." });
      setParsedData([]);
    }
  };

  const handleCSVChange = (text: string) => {
    setCsvText(text);
    parseCSVText(text);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setCsvText(''); // Clear CSV text when file is selected
      
      try {
        // Check if it's a CSV file
        if (selectedFile.name.endsWith('.csv') || selectedFile.type === 'text/csv') {
          const text = await selectedFile.text();
          handleCSVChange(text);
          return;
        }

        // Handle Excel files
        const workbook = new ExcelJS.Workbook();
        const arrayBuffer = await selectedFile.arrayBuffer();
        await workbook.xlsx.load(arrayBuffer);
        
        const worksheet = workbook.worksheets[0];
        const json: ParsedContact[] = [];
        
        // Get headers from first row
        const headerRow = worksheet.getRow(1);
        const headers: string[] = [];
        headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
          headers[colNumber - 1] = cell.value?.toString() || '';
        });
        
        // Parse data rows and deduplicate by email
        const jsonMap = new Map<string, ParsedContact>();
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber === 1) return; // Skip header row
          
          const rowData: ParsedContact = { email: '' };
          row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
            const header = headers[colNumber - 1];
            if (header) {
              rowData[header] = cell.value?.toString() || '';
            }
          });
          
          if (rowData.email && rowData.email.includes('@')) {
            // Normalize email and use as key for deduplication
            const normalizedEmail = rowData.email.toLowerCase().trim();
            jsonMap.set(normalizedEmail, { ...rowData, email: normalizedEmail });
          }
        });
        
        const validData = Array.from(jsonMap.values());
        setParsedData(validData);

        if(validData.length === 0) {
          toast.warning("No valid contacts found", { description: "Ensure the file has an 'email' column with valid email addresses." });
        }
      } catch (error) {
         console.error("File parsing error:", error);
         toast.error("File Parsing Error", { description: "Please ensure it's a valid CSV or Excel file." });
      }
    }
  };

  const handleImport = () => {
    if (parsedData.length === 0) {
      toast.warning("No data to import", { description: inputMode === 'file' ? "Please select a valid file with contacts." : "Please enter valid CSV data." });
      return;
    }

    startTransition(async () => {
      const plainData = JSON.parse(JSON.stringify(parsedData));
      const result = await importContacts(plainData, audienceId);
      
      if (result.error) {
        toast.error("Import Failed", { description: result.error });
      } else if (result.success) {
        toast.success("Import Successful", { description: result.success });
        setFile(null);
        setCsvText('');
        setParsedData([]);
        const fileInput = document.getElementById('file-upload') as HTMLInputElement;
        if(fileInput) fileInput.value = '';
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-start">
            <div>
                <CardTitle>Import Contacts</CardTitle>
                <CardDescription>Upload a file or paste CSV data to import contacts.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadSample}>
                <FileDown className="mr-2 h-4 w-4" />
                Sample File
            </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 pt-6">
        {/* Mode Toggle */}
        <div className="flex items-center gap-2 p-1 bg-muted/50 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setInputMode('file');
              setCsvText('');
              setParsedData([]);
            }}
            className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-all ${
              inputMode === 'file'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Upload className="inline h-4 w-4 mr-2" />
            File Upload
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('csv');
              setFile(null);
              const fileInput = document.getElementById('file-upload') as HTMLInputElement;
              if(fileInput) fileInput.value = '';
            }}
            className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-all ${
              inputMode === 'csv'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Type className="inline h-4 w-4 mr-2" />
            CSV Text
          </button>
        </div>

        {/* File Upload Mode */}
        {inputMode === 'file' && (
          <div className="space-y-2">
            <Input 
              id="file-upload" 
              type="file" 
              accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
              onChange={handleFileChange} 
            />
            <p className="text-xs text-muted-foreground">
              Ensure your file has a header row including an &apos;email&apos; column.
            </p>
          </div>
        )}

        {/* CSV Text Mode */}
        {inputMode === 'csv' && (
          <div className="space-y-2">
            <Label htmlFor="csv-input" className="text-sm font-medium">
              Paste CSV Data
            </Label>
            <Textarea
              id="csv-input"
              placeholder="email,phone_number,company_name,company_url,source&#10;contact@example.com,1234567890,Example Corp,https://example.com,Website&#10;info@sample.com,0987654321,Sample Inc,https://sample.com,LinkedIn"
              value={csvText}
              onChange={(e) => handleCSVChange(e.target.value)}
              className="min-h-[200px] font-mono text-sm"
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Paste CSV data with headers. First row should contain column names (email, phone_number, company_name, company_url, source).
            </p>
          </div>
        )}
        
        {parsedData.length > 0 && (
          <div className="p-4 bg-muted/50 rounded-md space-y-2 border border-border">
             <div className="flex items-center text-sm font-medium text-green-600 dark:text-green-400">
                <FileText className="h-4 w-4 mr-2" />
                <span>
                  {inputMode === 'file' ? file?.name : 'CSV Text'} - Found {parsedData.length} valid contacts.
                </span>
             </div>
             <p className="text-xs text-muted-foreground truncate">
               Headers: {Object.keys(parsedData[0]).join(', ')}
             </p>
          </div>
        )}

        <Button onClick={handleImport} disabled={isPending || parsedData.length === 0} className="w-full">
          {isPending ? ( <> <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Importing... </> ) 
          : ( <> <Upload className="mr-2 h-4 w-4" /> Import {parsedData.length > 0 ? `${parsedData.length} Contacts` : ''} </> )}
        </Button>
      </CardContent>
    </Card>
  );
}