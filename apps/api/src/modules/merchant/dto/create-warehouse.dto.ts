import { IsObject, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateWarehouseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/\S/, { message: 'Warehouse name must contain non-whitespace text' })
  name!: string;

  @IsOptional()
  @IsObject()
  address?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  managerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  managerPhone?: string;
}
