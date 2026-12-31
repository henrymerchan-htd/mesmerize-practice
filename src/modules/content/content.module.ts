import { Module } from '@nestjs/common';
import { ContentCatalogService } from './content-catalog.service.js';

@Module({ providers: [ContentCatalogService], exports: [ContentCatalogService] })
export class ContentModule {}
