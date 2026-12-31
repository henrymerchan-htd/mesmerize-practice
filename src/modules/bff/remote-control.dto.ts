import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PushContentDto {
  @ApiProperty({ example: 'R9-TS-0331', description: 'Screen serial (from GET /api/devices)' })
  deviceSerial: string;

  @ApiProperty({ example: 'video-t2d-intro', description: 'Content item id (from GET /api/content)' })
  contentItemId: string;
}

export class ChangeSessionDto {
  @ApiProperty({ enum: ['show', 'end'], example: 'show' })
  action: 'show' | 'end';

  @ApiPropertyOptional({ example: 'model3d-pancreas', description: "Required when action = 'show'" })
  contentItemId?: string;
}
