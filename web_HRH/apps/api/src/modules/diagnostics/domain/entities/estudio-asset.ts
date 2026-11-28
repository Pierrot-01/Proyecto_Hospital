export interface EstudioAssetProps {
  id: string;
  resultId: string;
  fileKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  hashSha256: string;
  assetOrder: number;
  createdAt?: Date;
}

export class EstudioAsset {
  private props: EstudioAssetProps;

  constructor(props: EstudioAssetProps) {
    if (props.sizeBytes > 5 * 1024 * 1024) {
      throw new Error('La imagen representativa supera el límite máximo permitido de 5 MB.');
    }
    const mime = props.mimeType.toLowerCase();
    if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/jpg') {
      throw new Error('Formato de imagen no soportado. Se requiere JPEG o PNG.');
    }
    if (!props.hashSha256) {
      throw new Error('El hash SHA-256 del asset es obligatorio.');
    }

    this.props = {
      ...props,
      createdAt: props.createdAt ?? new Date(),
    };
  }

  get id(): string {
    return this.props.id;
  }

  get resultId(): string {
    return this.props.resultId;
  }

  get fileKey(): string {
    return this.props.fileKey;
  }

  get fileName(): string {
    return this.props.fileName;
  }

  get mimeType(): string {
    return this.props.mimeType;
  }

  get sizeBytes(): number {
    return this.props.sizeBytes;
  }

  get hashSha256(): string {
    return this.props.hashSha256;
  }

  get assetOrder(): number {
    return this.props.assetOrder;
  }

  public toJSON(): EstudioAssetProps {
    return { ...this.props };
  }
}
