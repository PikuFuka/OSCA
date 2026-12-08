<?php

namespace App\Exports;

use Illuminate\Support\Carbon;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Drawing;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Mirrors MasterlistSheet's exact header (logos, municipality/office lines,
 * title, total count) and 20-column masterlist table plus a Signature column,
 * with improved presentation (repeating header row, zebra striping, wrapped
 * names, auto-fitted widths, frozen panes, print area, and page footer).
 */
class BirthdayCelebrantsExport implements WithTitle, WithEvents
{
    private const FONT_NAME = 'Arial';
    private const HEADER_BG = '1E3A8A';
    private const ZEBRA_BG = 'F8FAFC';

    public function __construct(
        private readonly string $sheetTitle,
        private readonly string $reportTitle,
        private readonly array $records,
        private readonly string $generatedBy = 'Administrator',
        private readonly string $provinceMunicipality = 'Municipality of Pagsanjan, Province of Laguna',
        private readonly string $officeName = 'Office of Senior Citizens Affairs (OSCA)',
        private readonly ?string $leftLogoPath = null,
        private readonly ?string $rightLogoPath = null,
    ) {
    }

    public function title(): string
    {
        $cleaned = preg_replace('/[\\\\\/\?\*\[\]\:]/', '', $this->sheetTitle) ?: 'Senior Birthdays';

        return mb_substr($cleaned, 0, 31);
    }

    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event) {
                /** @var Worksheet $sheet */
                $sheet = $event->sheet->getDelegate();

                $sheet->getParent()->getDefaultStyle()->getFont()->setName(self::FONT_NAME)->setSize(10);
                $sheet->getSheetView()->setZoomScale(80);
                $sheet->getDefaultRowDimension()->setRowHeight(20);

                // Page setup — Landscape Legal/A4 matching MasterlistSheet, fit width to 1 page
                $sheet->getPageSetup()
                    ->setOrientation(PageSetup::ORIENTATION_LANDSCAPE)
                    ->setPaperSize(PageSetup::PAPERSIZE_LEGAL)
                    ->setFitToWidth(1)
                    ->setFitToHeight(0);
                $sheet->getPageMargins()->setTop(0.5)->setBottom(0.65)->setLeft(0.35)->setRight(0.35);

                // Exact MasterlistSheet header layout + logos
                $this->writeHeader($sheet);
                $this->addHeaderLogos($sheet);

                $headerRow = 7;
                $headers = [
                    'SORT SEQ', 'FULL NAME', 'LAST NAME', 'FIRST NAME', 'MIDDLE NAME', 'EXT',
                    'ADDRESS', 'BARANGAY', 'GENDER', 'DATE OF BIRTH', 'MONTH', 'DAY', 'YEAR',
                    'AGE', 'CONTACT NUMBER', 'OSCA ID NO.', 'RRN NO.', 'NATIONAL ID NO.',
                    'STATUS', 'DATE REGISTERED', 'SIGNATURE',
                ];

                foreach ($headers as $index => $label) {
                    $col = Coordinate::stringFromColumnIndex($index + 1);
                    $sheet->setCellValue($col . $headerRow, $label);
                }

                $sheet->getStyle("A{$headerRow}:U{$headerRow}")->applyFromArray([
                    'font' => ['name' => self::FONT_NAME, 'bold' => true, 'size' => 9, 'color' => ['rgb' => 'FFFFFF']],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => self::HEADER_BG]],
                    'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '1E3A8A']]],
                    'alignment' => [
                        'horizontal' => Alignment::HORIZONTAL_CENTER,
                        'vertical' => Alignment::VERTICAL_CENTER,
                        'wrapText' => true,
                    ],
                ]);
                $sheet->getRowDimension($headerRow)->setRowHeight(28);

                // Track maximum lengths for clean auto-fit column widths
                $maxLens = array_map('mb_strlen', $headers);

                $startDataRow = $headerRow + 1;
                $currentRow = $startDataRow;

                foreach ($this->records as $idx => $rec) {
                    $rowValues = [
                        $idx + 1,
                        $rec['masterlistFullName'] ?? '',
                        $rec['lastName'] ?? '',
                        $rec['firstName'] ?? '',
                        $rec['middleName'] ?? '',
                        $rec['extensionName'] ?? '',
                        $rec['maskedAddress'] ?? '',
                        $rec['barangay'] ?? '',
                        $rec['sex'] ?? '',
                        $rec['dateOfBirth'] ?? '',
                        $rec['birthMonth'] ?? '',
                        $rec['birthDay'] ?? '',
                        $rec['birthYear'] ?? '',
                        $rec['turningAge'] ?? '',
                        $rec['maskedContact'] ?? '',
                        $rec['oscaId'] ?? '',
                        $rec['maskedRrn'] ?? '',
                        $rec['maskedNationalId'] ?? '',
                        $rec['status'] ?? 'Active',
                        $rec['dateRegistered'] ?? '',
                        '',
                    ];

                    foreach ($rowValues as $colIdx => $val) {
                        $col = Coordinate::stringFromColumnIndex($colIdx + 1);
                        $sheet->setCellValue($col . $currentRow, $val);
                        $valLen = mb_strlen((string) $val);
                        if ($valLen > $maxLens[$colIdx]) {
                            $maxLens[$colIdx] = $valLen;
                        }
                    }

                    $fillColor = ($idx % 2 === 1) ? self::ZEBRA_BG : 'FFFFFF';
                    $sheet->getStyle("A{$currentRow}:U{$currentRow}")->applyFromArray([
                        'font' => ['name' => self::FONT_NAME, 'size' => 9.5, 'color' => ['rgb' => '0F172A']],
                        'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $fillColor]],
                        'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'E2E8F0']]],
                        'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                    ]);

                    // Wrap long names & addresses cleanly
                    $sheet->getStyle("B{$currentRow}:E{$currentRow}")->getAlignment()->setWrapText(true);
                    $sheet->getStyle("G{$currentRow}:H{$currentRow}")->getAlignment()->setWrapText(true);

                    // Right-align numeric columns (SORT SEQ, MONTH, DAY, YEAR, AGE)
                    $sheet->getStyle("A{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                    $sheet->getStyle("K{$currentRow}:N{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

                    // Center compact codes & dates
                    $sheet->getStyle("F{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("I{$currentRow}:J{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("P{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("S{$currentRow}:U{$currentRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

                    // Extra vertical space so celebrants can sign comfortably when printed
                    $sheet->getRowDimension($currentRow)->setRowHeight(26);
                    $currentRow++;
                }

                // Total count footer row at the end of the table
                $totalRow = $currentRow;
                $sheet->mergeCells("A{$totalRow}:U{$totalRow}");
                $count = count($this->records);
                $sheet->setCellValue("A{$totalRow}", "TOTAL SENIORS: {$count}");
                $sheet->getStyle("A{$totalRow}:U{$totalRow}")->applyFromArray([
                    'font' => ['name' => self::FONT_NAME, 'bold' => true, 'size' => 10, 'color' => ['rgb' => '0F172A']],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'EFF6FF']],
                    'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'BFDBFE']]],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_RIGHT, 'vertical' => Alignment::VERTICAL_CENTER],
                ]);
                $sheet->getRowDimension($totalRow)->setRowHeight(24);

                // Auto-fit column widths with clean min/max bounds so no text cuts off
                $minWidths = [10, 26, 16, 16, 14, 7, 22, 20, 10, 14, 8, 8, 9, 8, 16, 15, 16, 18, 11, 16, 24];
                $maxWidths = [12, 36, 24, 24, 22, 10, 32, 28, 12, 16, 10, 10, 10, 10, 20, 20, 22, 24, 14, 18, 28];
                foreach ($maxLens as $colIdx => $len) {
                    $col = Coordinate::stringFromColumnIndex($colIdx + 1);
                    $fitted = max($minWidths[$colIdx], min($maxWidths[$colIdx], $len + 4));
                    $sheet->getColumnDimension($col)->setWidth($fitted);
                }

                // Freeze header row, repeat header row on printed pages, enable filter, set print area
                $sheet->freezePane('A' . $startDataRow);
                $sheet->getPageSetup()->setRowsToRepeatAtTopByStartAndEnd($headerRow, $headerRow);
                if ($count > 0) {
                    $sheet->setAutoFilter("A{$headerRow}:U" . ($currentRow - 1));
                }
                $sheet->getPageSetup()->setPrintArea("A1:U{$totalRow}");

                // Print footer: Admin name, generated Asia/Manila timestamp, and Page X of Y
                $generatedAt = Carbon::now('Asia/Manila')->format('F j, Y h:i A');
                $safeAdmin = str_replace('&', '&&', $this->generatedBy);
                $sheet->getHeaderFooter()->setOddFooter(
                    "&LGenerated by {$safeAdmin} · {$generatedAt} (Asia/Manila)&RPage &P of &N"
                );
            },
        ];
    }

    private function writeHeader(Worksheet $sheet): void
    {
        $sheet->mergeCells('A1:U1');
        $sheet->setCellValue('A1', 'Republic of the Philippines');
        $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getRowDimension(1)->setRowHeight(18);

        $sheet->mergeCells('A2:U2');
        $sheet->setCellValue('A2', $this->provinceMunicipality);
        $sheet->getStyle('A2')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getRowDimension(2)->setRowHeight(18);

        $sheet->mergeCells('A3:U3');
        $sheet->setCellValue('A3', $this->officeName);
        $sheet->getStyle('A3')->getFont()->setBold(true)->setSize(12);
        $sheet->getStyle('A3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getRowDimension(3)->setRowHeight(20);

        $sheet->getRowDimension(4)->setRowHeight(8);

        $sheet->mergeCells('A5:U5');
        $sheet->setCellValue('A5', $this->reportTitle);
        $sheet->getStyle('A5')->getFont()->setBold(true)->setSize(14);
        $sheet->getStyle('A5')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getRowDimension(5)->setRowHeight(24);

        $sheet->mergeCells('A6:U6');
        $sheet->setCellValue('A6', 'TOTAL SENIORS: ' . count($this->records));
        $sheet->getStyle('A6')->getFont()->setBold(true)->setSize(11);
        $sheet->getStyle('A6')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $sheet->getRowDimension(6)->setRowHeight(20);
    }

    private function addHeaderLogos(Worksheet $sheet): void
    {
        if ($this->leftLogoPath && file_exists($this->leftLogoPath)) {
            $drawingLeft = new Drawing();
            $drawingLeft->setName('Left Logo');
            $drawingLeft->setPath($this->leftLogoPath);
            $drawingLeft->setHeight(96);
            $drawingLeft->setCoordinates('G1');
            $drawingLeft->setOffsetY(4);
            $drawingLeft->setWorksheet($sheet);
        }

        if ($this->rightLogoPath && file_exists($this->rightLogoPath)) {
            $drawingRight = new Drawing();
            $drawingRight->setName('Right Logo');
            $drawingRight->setPath($this->rightLogoPath);
            $drawingRight->setHeight(96);
            $drawingRight->setCoordinates('N1');
            $drawingRight->setOffsetY(4);
            $drawingRight->setWorksheet($sheet);
        }
    }
}
