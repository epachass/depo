import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { API } from '@/App';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FileText, Printer } from 'lucide-react';

const PaymentPlanView = () => {
  const [searchParams] = useSearchParams();
  const lawsuitId = searchParams.get('id');
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (lawsuitId) {
      fetchPaymentPlan();
    }
  }, [lawsuitId]);

  const fetchPaymentPlan = async () => {
    try {
      const response = await axios.get(`${API}/lawsuits/${lawsuitId}/payment-plan`);
      setPaymentPlan(response.data);
    } catch (error) {
      console.error('Error fetching payment plan:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!paymentPlan) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-xl text-gray-600">Ödeme planı bulunamadı</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-5xl mx-auto">
        {/* Print Button */}
        <div className="mb-4 no-print">
          <Button onClick={handlePrint} className="bg-orange-600 hover:bg-orange-700">
            <Printer className="w-4 h-4 mr-2" />
            Yazdır
          </Button>
        </div>

        {/* Document */}
        <Card className="shadow-2xl">
          <CardContent className="p-12 bg-white" id="payment-plan-document">
            {/* Header */}
            <div className="text-center mb-8 border-b-4 border-orange-600 pb-6">
              <div className="flex items-center justify-center mb-4">
                <FileText className="w-16 h-16 text-orange-600" />
              </div>
              <h1 className="text-4xl font-bold text-gray-800 mb-2">{paymentPlan.document_title}</h1>
              <p className="text-gray-600">Belge No: {paymentPlan.document_number}</p>
              <p className="text-gray-600">Tarih: {paymentPlan.document_date}</p>
            </div>

            {/* Bank Info */}
            <div className="mb-8 bg-blue-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-blue-900 mb-3">BANKA BİLGİLERİ</h2>
              <div className="space-y-1 text-gray-700">
                <p className="font-bold text-lg">{paymentPlan.bank.name}</p>
                <p>{paymentPlan.bank.address}</p>
                <p>Telefon: {paymentPlan.bank.phone}</p>
                <p>Vergi Dairesi: {paymentPlan.bank.tax_office}</p>
                <p>Vergi No: {paymentPlan.bank.tax_number}</p>
              </div>
            </div>

            {/* Company Info */}
            <div className="mb-8 bg-orange-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-orange-900 mb-3">ŞİRKET BİLGİLERİ</h2>
              <div className="space-y-1 text-gray-700">
                <p className="font-bold text-lg">{paymentPlan.company.name}</p>
                <p>{paymentPlan.company.address}</p>
                <p>Vergi Dairesi: {paymentPlan.company.tax_office}</p>
                <p>Vergi No: {paymentPlan.company.tax_number}</p>
                <p>Yetkili: {paymentPlan.company.representative}</p>
              </div>
            </div>

            {/* Agreement Summary */}
            <div className="mb-8 bg-green-50 p-6 rounded-lg border-2 border-green-600">
              <h2 className="text-xl font-bold text-green-900 mb-4">ANLAŞMA ÖZETİ</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-600 text-sm">Toplam Alacak Tutarı</p>
                  <p className="text-3xl font-bold text-green-700">{formatCurrency(paymentPlan.agreement.total_amount)}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">Taksit Sayısı</p>
                  <p className="text-3xl font-bold text-green-700">{paymentPlan.agreement.installment_count} Taksit</p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-green-300">
                <p className="text-gray-600 text-sm">Her Bir Taksit Tutarı</p>
                <p className="text-2xl font-bold text-green-700">{formatCurrency(paymentPlan.agreement.installment_amount)}</p>
              </div>
            </div>

            {/* Installment Schedule */}
            <div className="mb-8">
              <h2 className="text-xl font-bold text-gray-800 mb-4">TAKSİT PLANI</h2>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-800 text-white">
                    <th className="border border-gray-600 px-4 py-3 text-left">Taksit No</th>
                    <th className="border border-gray-600 px-4 py-3 text-right">Tutar</th>
                    <th className="border border-gray-600 px-4 py-3 text-center">Vade Tarihi</th>
                    <th className="border border-gray-600 px-4 py-3 text-center">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentPlan.agreement.installments.map((installment, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                      <td className="border border-gray-300 px-4 py-3 font-semibold">Taksit {installment.number}</td>
                      <td className="border border-gray-300 px-4 py-3 text-right font-bold text-green-700">
                        {formatCurrency(installment.amount)}
                      </td>
                      <td className="border border-gray-300 px-4 py-3 text-center font-semibold">
                        {installment.due_date}
                      </td>
                      <td className="border border-gray-300 px-4 py-3 text-center">
                        <span className="px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-sm font-medium">
                          {installment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-green-600 text-white font-bold">
                    <td className="border border-green-700 px-4 py-3">TOPLAM</td>
                    <td className="border border-green-700 px-4 py-3 text-right text-lg">
                      {formatCurrency(paymentPlan.agreement.total_amount)}
                    </td>
                    <td className="border border-green-700 px-4 py-3" colSpan="2"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Terms and Conditions */}
            <div className="mb-8 bg-gray-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-gray-800 mb-4">ŞARTLAR VE KOŞULLAR</h2>
              <ol className="list-decimal list-inside space-y-2 text-gray-700">
                {paymentPlan.terms.map((term, index) => (
                  <li key={index} className="leading-relaxed">{term}</li>
                ))}
              </ol>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 mt-12 pt-8 border-t-2 border-gray-300">
              <div className="text-center">
                <div className="h-24 border-b-2 border-gray-400 mb-2"></div>
                <p className="font-bold text-gray-800">{paymentPlan.signatures.bank_representative}</p>
                <p className="text-sm text-gray-600 mt-1">T.C. Ziraat Bankası A.Ş.</p>
                <p className="text-sm text-gray-600">Kaşe ve İmza</p>
              </div>
              <div className="text-center">
                <div className="h-24 border-b-2 border-gray-400 mb-2"></div>
                <p className="font-bold text-gray-800">{paymentPlan.signatures.company_representative}</p>
                <p className="text-sm text-gray-600 mt-1">E.P.A Lojistik ve İlaç Taşıma</p>
                <p className="text-sm text-gray-600">Kaşe ve İmza</p>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-8 pt-6 border-t border-gray-300 text-center text-sm text-gray-500">
              <p>Bu belge elektronik ortamda oluşturulmuştur ve yasal olarak geçerlidir.</p>
              <p className="mt-1">Belge Tarihi: {new Date().toLocaleDateString('tr-TR')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
          #payment-plan-document {
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default PaymentPlanView;
