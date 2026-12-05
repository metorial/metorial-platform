import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db } from '@metorial/db';
import { accessibleInstanceWhere, accessibleOrganizationWhere } from '@metorial/tenant-access';
import { verifySignedFileDownloadKey } from '../lib/signedDownloadUrl';

let accessibleFileOwnerWhere = {
  AND: [
    { OR: [{ instanceOid: null }, { instance: accessibleInstanceWhere }] },
    { OR: [{ organizationOid: null }, { organization: accessibleOrganizationWhere }] }
  ]
};

class FileDownloadServiceImpl {
  async getFileByDownloadKey(d: { fileId: string; key: string }) {
    let fileLink = await db.fileLink.findFirst({
      where: {
        key: d.key,
        file: {
          id: d.fileId,
          status: 'active',
          ...accessibleFileOwnerWhere
        }
      },
      include: {
        file: true
      }
    });

    if (fileLink) {
      return {
        link: {
          expiresAt: fileLink.expiresAt
        },
        file: fileLink.file
      };
    }

    let signed = await verifySignedFileDownloadKey(d);
    if (!signed) throw new ServiceError(notFoundError('fileDownload', d.key));

    let file = await db.file.findFirst({
      where: {
        id: signed.fileId,
        storeId: signed.storeId,
        status: 'active',
        ...accessibleFileOwnerWhere
      }
    });

    if (!file) throw new ServiceError(notFoundError('fileDownload', d.key));

    return {
      link: {
        expiresAt: signed.expiresAt
      },
      file
    };
  }
}

export let fileDownloadService = Service.create(
  'cargoFileDownloadService',
  () => new FileDownloadServiceImpl()
).build();
