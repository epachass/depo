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
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-5xl mx-auto">
        {/* Print Button */}
        <div className="mb-4 no-print">
          <Button onClick={handlePrint} className="bg-red-700 hover:bg-red-800">
            <Printer className="w-4 h-4 mr-2" />
            Yazdır / İndir
          </Button>
        </div>

        {/* Document */}
        <Card className="shadow-2xl border-4 border-red-700">
          <CardContent className="p-0 bg-white" id="payment-plan-document">
            {/* Ziraat Bankası Header */}
            <div className="bg-gradient-to-r from-red-700 to-red-800 text-white p-8">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  {/* Ziraat Logo Placeholder */}
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center">
                    <div className="text-red-700 font-bold text-2xl">Z</div>
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold">T.C. ZİRAAT BANKASI A.Ş.</h1>
                    <p className="text-red-100 text-sm">Türkiye'nin Bankası</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-red-100">Belge No</p>
                  <p className="font-bold text-lg">{paymentPlan.document_number}</p>
                </div>
              </div>
            </div>

            {/* Court Decision Banner */}
            <div className="bg-yellow-50 border-y-4 border-yellow-600 p-6 text-center">
              <div className="flex items-center justify-center mb-2">
                <svg className="w-12 h-12 text-yellow-700" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v3.586L7.707 9.293a1 1 0 00-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 10.586V7z" clipRule="evenodd" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-yellow-900 mb-1">{paymentPlan.document_title}</h2>
              <p className="text-yellow-800 font-semibold text-lg">{paymentPlan.document_subtitle}</p>
              <p className="text-yellow-700 mt-2">{paymentPlan.court.name}</p>
              <p className="text-yellow-700">Karar Tarihi: {paymentPlan.court.decision_date} | Karar No: {paymentPlan.court.decision_number}</p>
            </div>

            <div className="p-12">{/* Rest of content */}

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
