import { IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, IsUUID } from 'class-validator';

export class CreateStoreDto {
  @IsUUID()
  orgId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/\S/, { message: 'Store display name must contain non-whitespace text' })
  displayName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  coverUrl?: string;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @Matches(/^[a-z]{2}(-[A-Z]{2})?$/)
  locale?: string;

  @IsOptional()
  @IsObject()
  address?: Record<string, unknown>;
}
