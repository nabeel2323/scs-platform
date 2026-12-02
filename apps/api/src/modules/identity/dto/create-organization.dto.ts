import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
export class CreateOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(160)
  @Matches(/\\S/, { message: 'Organization name must contain non-whitespace text' })
  name!: string;
  @IsIn(['WHOLESALER', 'RETAILER', 'LOGISTICS'])
  type!: 'WHOLESALER' | 'RETAILER' | 'LOGISTICS';
  @IsString()
  @Matches(/^[A-Z]{2}$/, { message: 'Country must be an uppercase ISO 3166-1 alpha-2 code' })
  country!: string;
  @IsOptional() @IsString() @MaxLength(200) legalName?: string;
  @IsOptional() @IsString() @MaxLength(64) taxId?: string;
}
