import {
    useEffect,
    useRef,
    useState
} from 'react'
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton
} from '@mui/material'
import {
    Download,
    PrinterIcon,
    XIcon
} from 'lucide-react'
import PropTypes from 'prop-types';
import Barcode from 'react-barcode'

import itemApi from '@api/item.js';
import { downloadBarcodePdf } from '@utils/barcode-pdf.js';


const ItemBarcodeModal = ({
    itemData = {},
    onClose
}) => {
    const printRef = useRef();
    const downloadRef = useRef(null);
    const downloadFeedbackRef = useRef(null);
    const [downloadStatus, setDownloadStatus] = useState('idle');
    const sku = itemData.sku;

    useEffect(() => () => {
        downloadRef.current?.abort();
    }, []);

    useEffect(() => {
        if (downloadStatus === 'success' || downloadStatus === 'error') {
            downloadFeedbackRef.current?.focus();
        }
    }, [downloadStatus]);

    const handleDownload = async () => {
        if (!sku || downloadRef.current) return;

        const controller = new AbortController();
        downloadRef.current = controller;
        setDownloadStatus('pending');

        try {
            const { data } = await itemApi.downloadBarcode(sku, { signal: controller.signal });
            if (controller.signal.aborted) return;

            downloadBarcodePdf(data, `barcode-${ sku }.pdf`);
            setDownloadStatus('success');
        } catch {
            if (!controller.signal.aborted) setDownloadStatus('error');
        } finally {
            downloadRef.current = null;
        }
    };

    const handlePrint = () => {
        const printContent = printRef.current;
        const windowPrint = window.open('', '', 'width=900,height=650');
        windowPrint.document.write('<html><head><title>Print Barcode</title>');
        windowPrint.document.write('<style>@media print { body { display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; } }</style>');
        windowPrint.document.write('</head><body>');
        windowPrint.document.write(printContent.innerHTML);
        windowPrint.document.write('</body></html>');
        windowPrint.document.close();
        windowPrint.focus();
        windowPrint.print();
        windowPrint.close();
    }

    return (
        <Dialog
            open={ !!itemData.sku }
            onClose={ onClose }
            maxWidth="xs"
            fullWidth
            aria-labelledby="item-barcode-title"
            aria-describedby="item-barcode-description"
        >
            <DialogTitle className="flex justify-between items-center">
                <span>
                    <span id="item-barcode-title" className="block font-bold">Cetak barcode</span>
                    <span id="item-barcode-description" className="mt-1 block text-sm font-normal text-gray-600">
                        { itemData.name } · { itemData.sku }
                    </span>
                </span>
                <IconButton onClick={ onClose } size="small" aria-label="Tutup pratinjau barcode">
                    <XIcon className="w-5 h-5" aria-hidden="true" />
                </IconButton>
            </DialogTitle>

            <DialogContent className="flex flex-col items-center justify-center py-8">
                <div ref={ printRef } className="text-center">
                    <div className="font-bold text-lg mb-2">{ itemData.name }</div>
                    <Barcode value={ itemData.sku || '' } />
                </div>
                { ['success', 'error'].includes(downloadStatus) && (
                    <Alert
                        className="mt-3 w-full"
                        severity={ downloadStatus === 'success' ? 'success' : 'error' }
                        role={ downloadStatus === 'success' ? 'status' : 'alert' }
                        tabIndex={ -1 }
                        ref={ downloadFeedbackRef }
                    >
                        { downloadStatus === 'success'
                            ? 'PDF barcode diunduh.'
                            : 'PDF barcode gagal diunduh. Coba lagi.' }
                    </Alert>
                ) }
            </DialogContent>

            <DialogActions className="p-4 pt-0" sx={ { flexWrap: 'wrap' } }>
                <Button onClick={ onClose } variant="outlined">
                    Batal
                </Button>
                <Button
                    startIcon={ <Download size={ 18 } aria-hidden="true" /> }
                    onClick={ handleDownload }
                    disabled={ downloadStatus === 'pending' }
                    aria-busy={ downloadStatus === 'pending' }
                >
                    { downloadStatus === 'pending' ? 'Mengunduh PDF…' : 'Unduh PDF' }
                </Button>
                <Button
                    variant="contained"
                    startIcon={ <PrinterIcon className="w-5 h-5" /> }
                    onClick={ handlePrint }
                >
                    Cetak
                </Button>
            </DialogActions>
        </Dialog>
    )
}

ItemBarcodeModal.propTypes = {
    itemData: PropTypes.object,
    onClose: PropTypes.func.isRequired
};

export default ItemBarcodeModal
