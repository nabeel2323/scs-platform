import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const DOCUMENT_TYPES = ['COMMERCIAL_REG', 'TAX_CERT', 'BANK_LETTER', 'NATIONAL_ID'];
const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export class UploadDocumentDto {
  @IsUUID()
  orgId!: string;

  @IsOptional()
  @IsUUID()
  storeId?: string;

  @IsIn(DOCUMENT_TYPES)
  docType!: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[^/\\]+$/)
  fileName!: string;

  @IsIn(DOCUMENT_MIME_TYPES)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  fileSize!: number;

  @IsString()
  @MaxLength(512)
  @Matches(/^quarantine\/docs\/[0-9a-f-]{36}\/(?:org|[0-9a-f-]{36})\/[0-9a-f-]{36}$/i)
  storageKey!: string;
}
