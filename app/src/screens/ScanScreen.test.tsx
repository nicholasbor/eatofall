import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';

import * as api from '../api';
import { renderScreen } from '../testing/renderScreen';
import { ScanScreen } from './ScanScreen';

// A stand-in camera that remembers its props, so a test can "scan" a barcode
const mockCamera: { props: { onBarcodeScanned?: (r: { data: string }) => void } } = { props: {} };
jest.mock('expo-camera', () => ({
  CameraView: (props: typeof mockCamera.props) => {
    mockCamera.props = props;
    return null;
  },
  useCameraPermissions: jest.fn(),
}));
jest.mock('../api');
const mock = jest.mocked(api);
const askPermission = jest.fn<() => Promise<never>>();

const BAR = { food_id: 9, name: 'muesli bar (Testbrand)', food_name: 'muesli bar (Testbrand)', packaged: true, kcal_per_100g: 420.4 };
const allow = (granted: boolean, canAskAgain = true) =>
  jest.mocked(useCameraPermissions).mockReturnValue([{ granted, canAskAgain } as never, askPermission, askPermission]);
const scan = (data: string) => act(async () => mockCamera.props.onBarcodeScanned?.({ data }));

beforeEach(() => {
  jest.clearAllMocks();
  allow(true);
});

describe('Scan a barcode', () => {
  it('finds the product and adds it, looking it up only once', async () => {
    mock.findByBarcode.mockResolvedValue(BAR);
    mock.addPantryItem.mockResolvedValue([]);
    await renderScreen(<ScanScreen />);
    const { onBarcodeScanned } = mockCamera.props;
    await act(async () => {
      onBarcodeScanned?.({ data: '9300652010374' });
      onBarcodeScanned?.({ data: '9300652010374' });
    });
    expect(mock.findByBarcode).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Muesli bar (Testbrand)')).toBeTruthy();
    expect(screen.getByText('Packaged, 420 kcal per 100 g')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add to pantry'));
    expect(mock.addPantryItem).toHaveBeenCalledWith(9, 'muesli bar (Testbrand)');
    expect(await screen.findByText('Muesli bar (Testbrand) is in your pantry.')).toBeTruthy();
  });

  it('says when it doesn’t have the product, and can scan again', async () => {
    mock.findByBarcode.mockResolvedValue(null);
    await renderScreen(<ScanScreen />);
    await scan('9300000000000');
    expect(await screen.findByText(/We don’t have that product/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Scan another'));
    mock.findByBarcode.mockResolvedValue(BAR);
    await scan('9300652010374');
    expect(await screen.findByText('Add to pantry')).toBeTruthy();
  });

  it('shows a failed look-up and lets you try again', async () => {
    mock.findByBarcode.mockRejectedValue(new api.ApiError('network', 'Can’t reach EATOFALL.'));
    await renderScreen(<ScanScreen />);
    await scan('9300652010374');
    expect(await screen.findByText('Can’t reach EATOFALL.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(screen.getByText(/Point the camera/)).toBeTruthy();
  });

  it('asks for the camera, or sends you to settings once refused', async () => {
    allow(false);
    await renderScreen(<ScanScreen />);
    await fireEvent.press(await screen.findByText('Allow camera'));
    expect(askPermission).toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('points to the phone’s settings when it can’t ask again', async () => {
    allow(false, false);
    await renderScreen(<ScanScreen />);
    expect(await screen.findByText('Open settings')).toBeTruthy();
  });
});
